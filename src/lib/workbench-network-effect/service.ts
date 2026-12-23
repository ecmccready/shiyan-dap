/**
 * M226 - Workbench Network-Effect & Endogenous ANT Infusion Engine Service
 * Contract: aethel.workbench-network-effect/1
 *
 * Stages:
 *   1. COMPUTE_SILICON vertical admission, portable namer and cycle validation
 *   2. M202 SQL ledger integrity check (409 LEDGER_TAMPER_DETECTED) and prior M226
 *      lineage hydration across cold restarts; replay guard (409 LINEAGE_REPLAY_DETECTED)
 *   3. Live M218 portable Grok/Hy4 ANT run (5-actor endogenous ANT graph; composes the
 *      M214 CPU_LIVE recursive self() proof anchored to the M213 archive root)
 *   4. Live M215 Workbench commercial utilization run (paired CPU_LIVE benchmarks,
 *      M211 zero-leakage experience, M212 Design Network provenance, M213 anchor)
 *   5. Live M222 cross-surface topological lineage integrity run
 *   6. Bind the emergent recursive self() sources into an infusion, infuse it into the
 *      5-actor Workbench network-effect graph, and quantify network-effect telemetry
 *   7. Seal HMAC-SHA256 WorkbenchNetworkEffectCertificate and persist M226 lineage
 */
import {
  DURABLE_DECISION_RECORD_SCHEMA,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DURABLE_FEEDBACK_ENTRY_SCHEMA,
  DurableFeedbackDecisionStore,
  FEEDBACK_LEDGER_GENESIS_DIGEST,
  canonicalSha256,
  type DurableDecisionPayload,
  type DurableDecisionRecord,
  type DurableFeedbackEntry,
  type DurableFeedbackEntryPayload,
} from "../durable-feedback-decisions";
import { buildDeterministicArchiveSnapshot, type HfReadOnlyFetch } from "../hf-topological-anchor/service";
import {
  PortableGrokHy4AntError,
  PortableGrokHy4AntService,
  verifyPortableGrokHy4AntCertificate,
} from "../portable-grok-hy4-ant";
import { antGraphSealFields } from "../portable-grok-hy4-ant/contract";
import {
  WorkbenchCommercialUtilizationError,
  WorkbenchCommercialUtilizationService,
} from "../workbench-commercial-utilization";
import {
  TopologicalLineageIntegrityError,
  TopologicalLineageIntegrityService,
  verifyTopologicalIntegrityCertificate,
} from "../topological-lineage-integrity";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  DEFAULT_PORTABLE_NAMER,
  EMERGENT_SELF_INFUSION_SCHEMA,
  EMERGENT_SELF_SOURCE_ORDER,
  ENDOGENOUS_ANT_ACTOR_IDS,
  FRONT_DOOR_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  LINEAGE_REPLAY_DETECTED,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  NETWORK_EFFECT_CORE_VALUE_METRIC,
  NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT,
  NETWORK_EFFECT_LINEAGE_GENESIS_DIGEST,
  NETWORK_EFFECT_SCOPE_TAG,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
  WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
  WORKBENCH_NETWORK_EFFECT_CERTIFICATE_SCHEMA,
  WORKBENCH_NETWORK_EFFECT_CONTRACT,
  WORKBENCH_NETWORK_EFFECT_GRAPH_SCHEMA,
  buildPortableModelProfile,
  canonicalJson,
  compoundingExperienceFactorOf,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  infusionDigestOf,
  isPortableModelNamer,
  networkEffectGraphDigestOf,
  networkEffectLineageDigestOf,
  round6,
  sourceDigestOf,
  timingSafeHexEqual,
  type AntActor,
  type AntActorId,
  type AntEdge,
  type EmergentSelfInfusion,
  type EmergentSelfSourceBinding,
  type NetworkEffectLineage,
  type NetworkEffectMissingEdgeProposal,
  type NetworkEffectTelemetry,
  type NetworkEffectVirtualSiliconAnnex,
  type PortableModelNamer,
  type WorkbenchNetworkEffectCertificate,
  type WorkbenchNetworkEffectCertificatePayload,
  type WorkbenchNetworkEffectGraph,
  type WorkbenchNetworkEffectGraphSealFields,
  type WorkbenchNetworkEffectVerificationResult,
} from "./contract";

export type WorkbenchNetworkEffectErrorCode =
  | "VERTICAL_SEPARATION_VIOLATION"
  | "INVALID_REQUEST"
  | "INVALID_NAMER"
  | "INVALID_CYCLE_COUNT"
  | "SIGNING_SECRET_REQUIRED"
  | "UPSTREAM_STAGE_FAILED"
  | typeof LINEAGE_REPLAY_DETECTED;

export class WorkbenchNetworkEffectError extends Error {
  readonly code: WorkbenchNetworkEffectErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(code: WorkbenchNetworkEffectErrorCode, message: string, httpStatus = 400, detail: Record<string, unknown> = {}) {
    super(message);
    this.name = "WorkbenchNetworkEffectError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunWorkbenchNetworkEffectInput {
  readonly tenantId: string;
  readonly vertical?: string;
  readonly verticalId?: string;
  readonly instanceId?: string;
  readonly namer?: string;
  readonly cycles?: number;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly expectedPrevLineageDigest?: string;
  readonly expectedRunSeq?: number;
  readonly signingSecret: string;
}

export interface RunWorkbenchNetworkEffectOutput {
  readonly certificate: WorkbenchNetworkEffectCertificate;
  readonly markdown: string;
}

export const WORKBENCH_NETWORK_EFFECT_MARKER = "M226_WORKBENCH_NETWORK_EFFECT:" as const;

interface PersistedLineageEntry {
  readonly runSeq: number;
  readonly certificateDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly networkEffectLineageDigest: string;
  readonly prevLineageDigest: string;
  readonly networkEffectGraphDigest: string;
  readonly verifiedDirectedEdgeCount: number;
  readonly compoundingExperienceFactor: number;
  readonly verifiedSamples: number;
  readonly instanceId: string;
}

const CANONICAL_ARCHIVE = buildDeterministicArchiveSnapshot({
  requested: false,
  attempted: false,
  datasetApiOk: false,
  treeApiOk: false,
  latestZOk: false,
  observedDatasetSha: null,
  fallbackReason: null,
  readOnlyGetRequestsOnly: true,
  timeoutMs: 0,
});

/** Canonical M213 read-only archive root digest (shiyan-dap/founder-z). */
export const CANONICAL_ARCHIVE_ROOT_DIGEST: string = CANONICAL_ARCHIVE.archiveRootDigest;
/** Canonical portable Grok/Hy4 default model reference digest. */
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST: string = buildPortableModelProfile().portableModelRefDigest;

function parsePersistedRuns(decisionRecords: readonly DurableDecisionRecord[]): PersistedLineageEntry[] {
  const entries: PersistedLineageEntry[] = [];
  for (const rec of decisionRecords) {
    const rationale = rec.payload.rationale;
    if (!rationale.startsWith(WORKBENCH_NETWORK_EFFECT_MARKER)) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rationale.slice(WORKBENCH_NETWORK_EFFECT_MARKER.length));
    } catch {
      continue;
    }
    if (typeof parsed !== "object" || parsed === null) continue;
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.runSeq === "number" &&
      typeof obj.certificateDigest === "string" &&
      typeof obj.prevRunCertificateDigest === "string" &&
      typeof obj.networkEffectLineageDigest === "string" &&
      typeof obj.prevLineageDigest === "string" &&
      typeof obj.networkEffectGraphDigest === "string" &&
      typeof obj.verifiedDirectedEdgeCount === "number" &&
      typeof obj.compoundingExperienceFactor === "number" &&
      typeof obj.verifiedSamples === "number" &&
      typeof obj.instanceId === "string"
    ) {
      entries.push({
        runSeq: obj.runSeq,
        certificateDigest: obj.certificateDigest,
        prevRunCertificateDigest: obj.prevRunCertificateDigest,
        networkEffectLineageDigest: obj.networkEffectLineageDigest,
        prevLineageDigest: obj.prevLineageDigest,
        networkEffectGraphDigest: obj.networkEffectGraphDigest,
        verifiedDirectedEdgeCount: obj.verifiedDirectedEdgeCount,
        compoundingExperienceFactor: obj.compoundingExperienceFactor,
        verifiedSamples: obj.verifiedSamples,
        instanceId: obj.instanceId,
      });
    }
  }
  return entries.sort((a, b) => a.runSeq - b.runSeq);
}

function mapUpstreamError(stage: "M218" | "M215" | "M222", err: unknown): unknown {
  if (
    err instanceof PortableGrokHy4AntError ||
    err instanceof WorkbenchCommercialUtilizationError ||
    err instanceof TopologicalLineageIntegrityError
  ) {
    if (err.code === "INVALID_NAMER") {
      return new WorkbenchNetworkEffectError("INVALID_NAMER", stage + " stage: " + err.message, 400, {
        stage,
        upstreamCode: err.code,
      });
    }
    const code: WorkbenchNetworkEffectErrorCode =
      err.code === "SIGNING_SECRET_REQUIRED" ? "SIGNING_SECRET_REQUIRED" : "UPSTREAM_STAGE_FAILED";
    return new WorkbenchNetworkEffectError(code, stage + " infusion stage: " + err.message, err.httpStatus, {
      stage,
      upstreamCode: err.code,
    });
  }
  return err;
}

function withSourceDigest(fields: Omit<EmergentSelfSourceBinding, "sourceDigest">): EmergentSelfSourceBinding {
  return { ...fields, sourceDigest: digestOf(fields) };
}

export function buildVirtualSiliconAnnex(): NetworkEffectVirtualSiliconAnnex {
  const seal = {
    substrate: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM" as const,
    benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK" as const,
    hardwareReadiness: "NOT_ESTABLISHED" as const,
    mixedIntoCpuLiveMetrics: false as const,
    physicalBoardStatus: "needs real board" as const,
  };
  return { ...seal, annexDigest: digestOf(seal) };
}

function annexIsolated(a: NetworkEffectVirtualSiliconAnnex | null): boolean {
  if (a === null) return true;
  const { annexDigest, ...seal } = a;
  return (
    a.substrate === "SIMULATION_ONLY" &&
    a.evidenceOnly === true &&
    a.benchmarkClass === "NOT_A_PHYSICAL_CHIP_BENCHMARK" &&
    a.mixedIntoCpuLiveMetrics === false &&
    a.physicalBoardStatus === "needs real board" &&
    timingSafeHexEqual(digestOf(seal), annexDigest)
  );
}

export interface GraphPriorState {
  readonly priorVerifiedDirectedEdgeCount: number | null;
  readonly priorCompoundingExperienceFactor: number | null;
  readonly priorVerifiedSamples: number | null;
}

interface GraphBuildInput extends GraphPriorState {
  readonly sourceGraph: WorkbenchNetworkEffectCertificateSourceGraph;
  readonly infusion: EmergentSelfInfusion;
  readonly designReuseVerified: boolean;
  readonly designProvenanceDigest: string;
}

type WorkbenchNetworkEffectCertificateSourceGraph = import("./contract").EndogenousAntGraph;

/**
 * Recomputes the structural telemetry of a network-effect graph from its actors,
 * edges, proposals and infusion. Prior-run fields are carried from the stored
 * telemetry (they are bound by the graph digest and the HMAC seal).
 */
export function buildInfusedNetworkEffectGraph(input: GraphBuildInput): WorkbenchNetworkEffectGraph {
  const src = input.sourceGraph;
  const inf = input.infusion;
  const cpu = inf.m215AllBitExactParity && inf.m215AllTrialsFullCostVerified;

  const actors: AntActor[] = src.actors.map((a) => {
    if (a.actorId === "WORKBENCH_B") {
      return {
        ...a,
        stackBinding: a.stackBinding + " + M215 Workbench commercial utilization",
        bindingDigest: digestOf({ source: a.bindingDigest, m215: inf.sources.find((s) => s.sourceId === "M215_WORKBENCH_COMMERCIAL_UTILIZATION")?.referenceDigest ?? "" }),
      };
    }
    if (a.actorId === "MEMORY_ARCHIVE_M") {
      return {
        ...a,
        stackBinding: a.stackBinding + " + M222 topological lineage integrity",
        bindingDigest: digestOf({ source: a.bindingDigest, m222: inf.m222CrossSurfaceLineageDigest }),
      };
    }
    return { ...a };
  });

  const infused = (
    from: AntActorId,
    to: AntActorId,
    kind: AntEdge["kind"],
    verified: boolean,
    evidence: unknown
  ): AntEdge => ({
    edgeId: "M226_INFUSED:" + from + "->" + to + ":" + kind,
    from,
    to,
    kind,
    verified,
    evidenceDigest: digestOf(evidence),
  });

  const edges: AntEdge[] = [
    ...src.edges.map((e) => ({ ...e })),
    infused("MARKETPLACE_REGISTRY_K", "CONTROL_A", "REFERENCES_DESIGN_LINEAGE", input.designReuseVerified && cpu, {
      designProvenanceDigest: input.designProvenanceDigest,
      infusionDigest: inf.infusionDigest,
      gate: NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT,
    }),
    infused("WORKBENCH_B", "ACTOR_NETWORK_N", "RECORDS_VERIFIED_OUTCOME", cpu && inf.allSourcesVerified, {
      m215IntSort: inf.m215IntSortMedianNetImprovementRatio,
      infusionDigest: inf.infusionDigest,
    }),
  ];

  const hasVerified = (from: AntActorId, to: AntActorId): boolean =>
    edges.some((e) => e.from === from && e.to === to && e.verified);

  const missingEdgeProposals: NetworkEffectMissingEdgeProposal[] = src.missingEdgeProposals.map((p) => {
    const closed = hasVerified(p.from, p.to);
    return {
      proposalId: p.proposalId,
      from: p.from,
      to: p.to,
      rationale: p.rationale,
      status: "PROPOSED_NOT_VERIFIED" as const,
      closureStatus: closed
        ? ("CLOSED_BY_VERIFIED_INFUSED_EDGE" as const)
        : ("OPEN_AWAITING_VERIFIED_CPU_LIVE_EVIDENCE" as const),
      closureRationale: closed
        ? "Closed by a verified M226 infused edge backed by M215 M212 Design Network provenance and CPU_LIVE M172 bit-exact parity; remains subject to all acceptance gates."
        : "Open: no verified CPU_LIVE edge yet connects these actors; the proposal informs Control A only and never overrides acceptance gates.",
      overridesGate: false as const,
    };
  });

  const actorCount = actors.length;
  const verifiedDirectedEdgeCount = edges.filter((e) => e.verified).length;
  const maxDirectedEdges = actorCount * (actorCount - 1);
  const coordinationGainRatio = src.networkEffect.coordinationGainRatio;
  const verifiedSourceCount = inf.verifiedSourceCount;

  const wbRatio = inf.m215IntSortMedianNetImprovementRatio;
  const telemetry: NetworkEffectTelemetry = {
    actorCount: 5,
    candidateDirectedEdgeCount: edges.length + missingEdgeProposals.filter((p) => p.closureStatus !== "CLOSED_BY_VERIFIED_INFUSED_EDGE").length,
    verifiedDirectedEdgeCount,
    infusedEdgeCount: edges.filter((e) => e.edgeId.startsWith("M226_INFUSED:")).length,
    missingEdgeProposalCount: missingEdgeProposals.length,
    openMissingEdgeProposalCount: missingEdgeProposals.filter((p) => p.closureStatus === "OPEN_AWAITING_VERIFIED_CPU_LIVE_EVIDENCE").length,
    closedMissingEdgeProposalCount: missingEdgeProposals.filter((p) => p.closureStatus === "CLOSED_BY_VERIFIED_INFUSED_EDGE").length,
    maxDirectedEdges,
    networkDensity: round6(maxDirectedEdges > 0 ? verifiedDirectedEdgeCount / maxDirectedEdges : 0),
    priorVerifiedDirectedEdgeCount: input.priorVerifiedDirectedEdgeCount,
    verifiedDirectedEdgeDelta:
      input.priorVerifiedDirectedEdgeCount === null ? 0 : verifiedDirectedEdgeCount - input.priorVerifiedDirectedEdgeCount,
    priorCompoundingExperienceFactor: input.priorCompoundingExperienceFactor,
    priorVerifiedSamples: input.priorVerifiedSamples,
    compoundingExperienceFactor: compoundingExperienceFactorOf({
      actorCount,
      verifiedDirectedEdgeCount,
      coordinationGainRatio,
      verifiedSourceCount,
      sourceCount: inf.sources.length,
      verifiedSamples: inf.m211TotalVerifiedSamples,
      priorVerifiedSamples: input.priorVerifiedSamples,
    }),
    compoundingBasis: "VERIFIED_EDGE_DENSITY_X_COORDINATION_GAIN_X_VERIFIED_SOURCE_COVERAGE_X_EXPERIENCE_GROWTH",
    workbenchNetComputeImprovement: {
      metric: NETWORK_EFFECT_CORE_VALUE_METRIC,
      substrate: "CPU_LIVE",
      basis: "M215_WORKBENCH_PAIRED_CPU_LIVE_BENCHMARKS",
      intSortMedianNetImprovementRatio: wbRatio,
      modelIntSortFinalMedianNetImprovementRatio: src.networkEffect.cpuLiveIntSortMedianNetImprovementRatio,
      aggregateVerifiedUsefulOutcomesPerTotalComputeCost: inf.m215AggregateVerifiedUsefulOutcomesPerTotalComputeCost,
      totalPairedTrials: inf.m215TotalPairedTrials,
      totalTrialsPassingParity: inf.m215TotalTrialsPassingParity,
      allBitExactParity: inf.m215AllBitExactParity,
      allTrialsFullCostVerified: inf.m215AllTrialsFullCostVerified,
      fullCostComponents: 6,
      verified:
        cpu &&
        inf.m215TotalPairedTrials > 0 &&
        inf.m215TotalTrialsPassingParity === inf.m215TotalPairedTrials &&
        wbRatio !== null &&
        wbRatio > 1,
    },
    coordinationGainRatio,
    coordinationGainBasis: "CPU_LIVE_MEAN_MEDIAN_NET_IMPROVEMENT_RATIO_FINAL_RECURSIVE_CYCLE",
    gateNonOverrideInvariant: true,
    gateNonOverrideStatement: NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT,
    scopeTag: NETWORK_EFFECT_SCOPE_TAG,
  };

  const seal: WorkbenchNetworkEffectGraphSealFields = {
    schema: WORKBENCH_NETWORK_EFFECT_GRAPH_SCHEMA,
    actors,
    edges,
    missingEdgeProposals,
    telemetry,
    sourceAntGraphDigest: src.antGraphDigest,
    infusionDigest: inf.infusionDigest,
    portableModelRefDigest: inf.portableModelRefDigest,
    archiveRootDigest: inf.archiveRootDigest,
    recursiveSelfRootDigest: src.recursiveSelfRootDigest,
    selectedNamer: inf.selectedNamer,
  };
  return { ...seal, networkEffectGraphDigest: networkEffectGraphDigestOf(seal) };
}

export class WorkbenchNetworkEffectService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly defaultInstanceId: string;
  readonly m218Service: PortableGrokHy4AntService;
  readonly m215Service: WorkbenchCommercialUtilizationService;
  readonly m222Service: TopologicalLineageIntegrityService;

  constructor(
    durableStore: DurableFeedbackDecisionStore,
    defaultInstanceId = "m226-workbench-network-effect-instance",
    fetchImpl?: HfReadOnlyFetch
  ) {
    this.durableStore = durableStore;
    this.defaultInstanceId = defaultInstanceId;
    this.m218Service = new PortableGrokHy4AntService(durableStore, defaultInstanceId + ":m218", fetchImpl);
    this.m215Service = new WorkbenchCommercialUtilizationService(durableStore, defaultInstanceId + ":m215");
    this.m222Service = new TopologicalLineageIntegrityService(durableStore, defaultInstanceId + ":m222", fetchImpl);
  }

  async runWorkbenchNetworkEffect(input: RunWorkbenchNetworkEffectInput): Promise<RunWorkbenchNetworkEffectOutput> {
    const tenantId = input.tenantId.trim();
    if (tenantId.length === 0) {
      throw new WorkbenchNetworkEffectError("INVALID_REQUEST", "tenantId is required.", 400);
    }

    const declaredVertical = (input.verticalId ?? input.vertical ?? FRONT_DOOR_VERTICAL).trim();
    if (declaredVertical !== FRONT_DOOR_VERTICAL) {
      throw new WorkbenchNetworkEffectError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M226 Workbench network-effect infusion serves only COMPUTE_SILICON; received vertical '" + declaredVertical + "'.",
        400,
        { receivedVertical: declaredVertical, requiredVertical: FRONT_DOOR_VERTICAL }
      );
    }

    let selectedNamer: PortableModelNamer = DEFAULT_PORTABLE_NAMER;
    if (input.namer !== undefined) {
      if (!isPortableModelNamer(input.namer)) {
        throw new WorkbenchNetworkEffectError(
          "INVALID_NAMER",
          "namer must be one of the portable model family grok_fast, hy4_deep, grok_bot.",
          400,
          { receivedNamer: input.namer, allowedNamers: ["grok_fast", "hy4_deep", "grok_bot"] }
        );
      }
      selectedNamer = input.namer;
    }

    if (input.cycles !== undefined) {
      const c = input.cycles;
      if (!Number.isInteger(c) || c < MIN_RECURSIVE_CYCLES || c > MAX_RECURSIVE_CYCLES) {
        throw new WorkbenchNetworkEffectError(
          "INVALID_CYCLE_COUNT",
          "cycles must be an integer between " + String(MIN_RECURSIVE_CYCLES) + " and " + String(MAX_RECURSIVE_CYCLES) + ".",
          400,
          { receivedCycles: c }
        );
      }
    }

    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new WorkbenchNetworkEffectError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to seal M226 Workbench network-effect certificates.",
        503
      );
    }

    const instanceId = (input.instanceId ?? this.defaultInstanceId).trim() || this.defaultInstanceId;

    // Stage 2: M202 integrity (409 on tamper) + prior M226 lineage.
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);
    const priorRuns = parsePersistedRuns(hydratedBefore.decisionRecords);
    const runSeq = priorRuns.length + 1;
    const lastPrior = priorRuns.length > 0 ? priorRuns[priorRuns.length - 1] : null;
    const prevRunCertificateDigest = lastPrior ? lastPrior.certificateDigest : NETWORK_EFFECT_LINEAGE_GENESIS_DIGEST;
    const prevLineageDigest = lastPrior ? lastPrior.networkEffectLineageDigest : NETWORK_EFFECT_LINEAGE_GENESIS_DIGEST;

    if (input.expectedRunSeq !== undefined && input.expectedRunSeq !== runSeq) {
      throw new WorkbenchNetworkEffectError(
        LINEAGE_REPLAY_DETECTED,
        "expectedRunSeq " + String(input.expectedRunSeq) + " does not match the next lineage sequence " + String(runSeq) + " (replay or stale epoch).",
        409,
        { expectedRunSeq: input.expectedRunSeq, nextRunSeq: runSeq }
      );
    }
    if (input.expectedPrevLineageDigest !== undefined && input.expectedPrevLineageDigest !== prevLineageDigest) {
      throw new WorkbenchNetworkEffectError(
        LINEAGE_REPLAY_DETECTED,
        "expectedPrevLineageDigest does not match the current lineage head (replay or stale epoch).",
        409,
        { expectedPrevLineageDigest: input.expectedPrevLineageDigest, currentPrevLineageDigest: prevLineageDigest }
      );
    }

    // Stage 3: live M218.
    let m218Result;
    try {
      m218Result = await this.m218Service.runPortableGrokHy4Ant({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId: instanceId + ":m218",
        namer: selectedNamer,
        cycles: input.cycles,
        includeVirtualSiliconAnnex: false,
        signingSecret,
      });
    } catch (err: unknown) {
      throw mapUpstreamError("M218", err);
    }
    const m218 = m218Result.certificate;
    const m218Valid = verifyPortableGrokHy4AntCertificate(m218, signingSecret).valid;
    const rs = m218.payload.recursiveSelfAnchor;
    const graph = m218.payload.endogenousAntGraph;
    const sourceGraphValid = timingSafeHexEqual(digestOf(antGraphSealFields(graph)), graph.antGraphDigest);

    // Stage 4: live M215.
    let m215Result;
    try {
      m215Result = await this.m215Service.runUtilization({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId: instanceId + ":m215",
        includeVirtualSiliconAnnex: false,
        signingSecret,
      });
    } catch (err: unknown) {
      throw mapUpstreamError("M215", err);
    }
    const m215 = m215Result.certificate;
    const m215Valid = this.m215Service.verifyCertificate(m215, signingSecret).valid;

    // Stage 5: live M222.
    let m222Result;
    try {
      m222Result = await this.m222Service.runTopologicalLineageIntegrity({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId: instanceId + ":m222",
        cycles: input.cycles,
        includeVirtualSiliconAnnex: false,
        signingSecret,
      });
    } catch (err: unknown) {
      throw mapUpstreamError("M222", err);
    }
    const m222 = m222Result.certificate;
    const m222Valid = verifyTopologicalIntegrityCertificate(m222, signingSecret).valid;

    const priorInstances = new Set(priorRuns.map((r) => r.instanceId));
    const lineageContinuous =
      priorRuns.length === 0
        ? prevRunCertificateDigest === NETWORK_EFFECT_LINEAGE_GENESIS_DIGEST &&
          prevLineageDigest === NETWORK_EFFECT_LINEAGE_GENESIS_DIGEST
        : priorRuns.every(
            (r, i) =>
              r.runSeq === i + 1 &&
              r.prevRunCertificateDigest === (i === 0 ? NETWORK_EFFECT_LINEAGE_GENESIS_DIGEST : priorRuns[i - 1].certificateDigest) &&
              r.prevLineageDigest === (i === 0 ? NETWORK_EFFECT_LINEAGE_GENESIS_DIGEST : priorRuns[i - 1].networkEffectLineageDigest)
          );

    const hydratedComposed = await this.durableStore.loadTenantState(tenantId);
    const runEpoch = hydratedComposed.currentEpoch + 1;

    // Stage 6: bind emergent recursive self() sources.
    const hf = m215.payload.hfRootAnchor;
    const pool = m215.payload.experiencePoolBinding;
    const dn = m215.payload.designNetworkProvenance;
    const cpu = m215.payload.cpuLiveUtilization;
    const gate = m215.payload.acceptanceGate;

    const sources: EmergentSelfSourceBinding[] = [
      withSourceDigest({
        sourceId: "M213_HF_ARCHIVE_ROOT",
        contract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
        referenceDigest: hf.m213CertificateDigest,
        archiveRootDigest: hf.archiveRootDigest,
        verified:
          hf.m213CertificateVerified &&
          hf.readOnly === true &&
          hf.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
          rs.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST,
      }),
      withSourceDigest({
        sourceId: "M214_RECURSIVE_SELF",
        contract: RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
        referenceDigest: rs.m214CertificateDigest,
        archiveRootDigest: rs.archiveRootDigest,
        verified:
          rs.m214CertificateValid &&
          rs.substrate === "CPU_LIVE" &&
          rs.allBitExactParity &&
          rs.totalPairedTrials > 0 &&
          rs.totalTrialsPassingParity === rs.totalPairedTrials &&
          rs.chainContinuous,
      }),
      withSourceDigest({
        sourceId: "M215_WORKBENCH_COMMERCIAL_UTILIZATION",
        contract: WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
        referenceDigest: m215.payloadDigest,
        archiveRootDigest: hf.archiveRootDigest,
        verified:
          m215Valid &&
          cpu.substrate === "CPU_LIVE" &&
          cpu.allBitExactParity &&
          cpu.totalPairedTrials > 0 &&
          cpu.totalTrialsPassingParity === cpu.totalPairedTrials &&
          m215.payload.tenantId === tenantId,
      }),
      withSourceDigest({
        sourceId: "M218_PORTABLE_GROK_HY4_ANT",
        contract: PORTABLE_GROK_HY4_ANT_CONTRACT,
        referenceDigest: m218.payloadDigest,
        archiveRootDigest: graph.archiveRootDigest,
        verified:
          m218Valid &&
          sourceGraphValid &&
          m218.payload.portableModelProfile.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
          m218.payload.portableModelSelection.selectedNamer === selectedNamer &&
          graph.networkEffect.actorCount === 5 &&
          graph.networkEffect.gateNonOverrideInvariant === true &&
          m218.payload.tenantId === tenantId,
      }),
      withSourceDigest({
        sourceId: "M222_TOPOLOGICAL_LINEAGE_INTEGRITY",
        contract: TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
        referenceDigest: m222.payloadDigest,
        archiveRootDigest: m222.payload.anchors.m213.archiveRootDigest,
        verified: m222Valid && m222.payload.anchors.m213.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST && m222.payload.tenantId === tenantId,
      }),
    ];
    const verifiedSourceCount = sources.filter((s) => s.verified).length;

    const infusionFields: Omit<EmergentSelfInfusion, "infusionDigest"> = {
      schema: EMERGENT_SELF_INFUSION_SCHEMA,
      order: EMERGENT_SELF_SOURCE_ORDER,
      sources,
      archiveRootDigest: hf.archiveRootDigest,
      canonicalArchiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: m218.payload.portableModelProfile.portableModelRefDigest,
      canonicalPortableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      defaultNamer: DEFAULT_PORTABLE_NAMER,
      selectedNamer,
      recursiveSelfRootDigest: rs.recursiveSelfRootDigest,
      m214Substrate: "CPU_LIVE",
      m214AllBitExactParity: rs.allBitExactParity,
      m215AllBitExactParity: cpu.allBitExactParity,
      m215AllTrialsFullCostVerified: cpu.allTrialsFullCostVerified,
      m215TotalPairedTrials: cpu.totalPairedTrials,
      m215TotalTrialsPassingParity: cpu.totalTrialsPassingParity,
      m215IntSortMedianNetImprovementRatio: cpu.intSortMedianNetImprovementRatio,
      m215AggregateVerifiedUsefulOutcomesPerTotalComputeCost: cpu.aggregateVerifiedUsefulOutcomesPerTotalComputeCost,
      m215AcceptanceGatePassed: gate.passed,
      m215AcceptanceGateVerdict: gate.verdict,
      m211ZeroTenantLeakagePassed: pool.zeroTenantLeakagePassed && rs.m211ZeroTenantLeakagePassed,
      m211TotalVerifiedSamples: pool.totalVerifiedSamples,
      m212DesignLineageValid: dn.lineageValid && dn.provenanceUnbroken && dn.m212RecordVerified,
      m222AnchorSetDigest: m222.payload.anchorSetDigest,
      m222CrossSurfaceLineageDigest: m222.payload.lineage.crossSurfaceLineageDigest,
      verifiedSourceCount,
      allSourcesVerified: verifiedSourceCount === sources.length && sources.length === EMERGENT_SELF_SOURCE_ORDER.length,
    };
    const infusion: EmergentSelfInfusion = { ...infusionFields, infusionDigest: digestOf(infusionFields) };

    const networkEffectGraph = buildInfusedNetworkEffectGraph({
      sourceGraph: graph,
      infusion,
      designReuseVerified: infusionFields.m212DesignLineageValid && dn.foundryArenaMixedIntoCpuLiveMetrics === false,
      designProvenanceDigest: dn.m212RecordDigest,
      priorVerifiedDirectedEdgeCount: lastPrior ? lastPrior.verifiedDirectedEdgeCount : null,
      priorCompoundingExperienceFactor: lastPrior ? lastPrior.compoundingExperienceFactor : null,
      priorVerifiedSamples: lastPrior ? lastPrior.verifiedSamples : null,
    });

    const networkEffectLineageDigest = networkEffectLineageDigestOf({
      runSeq,
      networkEffectGraphDigest: networkEffectGraph.networkEffectGraphDigest,
      infusionDigest: infusion.infusionDigest,
      prevLineageDigest,
      prevRunCertificateDigest,
      m202EpochBefore: hydratedBefore.currentEpoch,
      m202DecisionHeadDigestBefore: hydratedBefore.decisionHeadDigest,
    });

    const lineage: NetworkEffectLineage = {
      runSeq,
      prevRunCertificateDigest,
      prevLineageDigest,
      networkEffectLineageDigest,
      priorRunCount: priorRuns.length,
      priorRunCertificateDigests: priorRuns.map((r) => r.certificateDigest),
      coldRestartHydrated: priorRuns.length > 0 && !priorInstances.has(instanceId),
      lineageContinuous,
      ledger: {
        ledgerContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
        m202EpochBefore: hydratedBefore.currentEpoch,
        m202EpochAfter: runEpoch,
        m202EpochAfterComposedSources: hydratedComposed.currentEpoch,
        m202FeedbackHeadDigestBefore: hydratedBefore.feedbackHeadDigest,
        m202DecisionHeadDigestBefore: hydratedBefore.decisionHeadDigest,
        m202StorageVerticalId: FRONT_DOOR_VERTICAL,
      },
    };

    const issuedAt = new Date().toISOString();
    const payload: WorkbenchNetworkEffectCertificatePayload = {
      schema: WORKBENCH_NETWORK_EFFECT_CERTIFICATE_SCHEMA,
      contract: WORKBENCH_NETWORK_EFFECT_CONTRACT,
      certificateId:
        "m226-" + tenantId + "-run" + String(runSeq) + "-" + digestOf({ tenantId, runSeq, networkEffectLineageDigest }).slice(0, 12),
      tenantId,
      verticalId: FRONT_DOOR_VERTICAL,
      vertical: FRONT_DOOR_VERTICAL,
      frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
      instanceId,
      issuedAt,
      scopeTag: NETWORK_EFFECT_SCOPE_TAG,
      gateNonOverrideInvariant: true,
      gateNonOverrideStatement: NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT,
      emergentSelfInfusion: infusion,
      networkEffectGraph,
      networkEffectGraphDigest: networkEffectGraph.networkEffectGraphDigest,
      lineage,
      virtualSiliconAnnex: input.includeVirtualSiliconAnnex === true ? buildVirtualSiliconAnnex() : null,
      commercialSafety: {
        billingMutationExecuted: false,
        stripeWritesExecuted: false,
        outboundExecuted: false,
        humanApprovalExecuted: false,
        huggingFaceWritesExecuted: false,
        acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
      },
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
    };
    const payloadDigest = digestOf(payload);
    const signature = hmacSha256Hex(signingSecret, payloadDigest);
    const certificate: WorkbenchNetworkEffectCertificate = deepFreeze({ payload, payloadDigest, signature });

    await this.persistLineage({
      tenantId,
      instanceId,
      hydratedComposed,
      runEpoch,
      issuedAt,
      payloadDigest,
      persisted: {
        runSeq,
        certificateDigest: payloadDigest,
        prevRunCertificateDigest,
        networkEffectLineageDigest,
        prevLineageDigest,
        networkEffectGraphDigest: networkEffectGraph.networkEffectGraphDigest,
        verifiedDirectedEdgeCount: networkEffectGraph.telemetry.verifiedDirectedEdgeCount,
        compoundingExperienceFactor: networkEffectGraph.telemetry.compoundingExperienceFactor,
        verifiedSamples: infusion.m211TotalVerifiedSamples,
        instanceId,
      },
    });

    return { certificate, markdown: renderWorkbenchNetworkEffectMarkdown(certificate) };
  }

  private async persistLineage(args: {
    readonly tenantId: string;
    readonly instanceId: string;
    readonly hydratedComposed: Awaited<ReturnType<DurableFeedbackDecisionStore["loadTenantState"]>>;
    readonly runEpoch: number;
    readonly issuedAt: string;
    readonly payloadDigest: string;
    readonly persisted: PersistedLineageEntry;
  }): Promise<void> {
    const { tenantId, instanceId, hydratedComposed: h, runEpoch, issuedAt } = args;
    const latestFeedback = h.feedbackEntries[h.feedbackEntries.length - 1];
    const latestDecision = h.decisionRecords[h.decisionRecords.length - 1];

    // Ledger anchor only: metrics carried forward unchanged from the prior head.
    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: h.feedbackEntries.length + 1,
      epoch: runEpoch,
      prevEntryDigest: h.feedbackEntries.length > 0 ? h.feedbackHeadDigest : FEEDBACK_LEDGER_GENESIS_DIGEST,
      sourceReceiptDigest: args.payloadDigest,
      substrate: "CPU_LIVE",
      metric: CORE_VALUE_METRIC,
      allBitExactParity: latestFeedback ? latestFeedback.payload.allBitExactParity : true,
      totalVerifiedOutcomes: latestFeedback ? latestFeedback.payload.totalVerifiedOutcomes : 0,
      totalBaselineComputeMs: latestFeedback ? latestFeedback.payload.totalBaselineComputeMs : 0,
      totalOptimizedComputeMs: latestFeedback ? latestFeedback.payload.totalOptimizedComputeMs : 0,
      baselineOutcomesPerSec: latestFeedback ? latestFeedback.payload.baselineOutcomesPerSec : 0,
      optimizedOutcomesPerSec: latestFeedback ? latestFeedback.payload.optimizedOutcomesPerSec : 0,
      efficiencyRatio: latestFeedback ? latestFeedback.payload.efficiencyRatio : 0,
      familyMeasurements: latestFeedback ? latestFeedback.payload.familyMeasurements : [],
      instanceId,
      recordedAt: issuedAt,
    };
    const feedbackEntry: DurableFeedbackEntry = {
      payload: feedbackPayload,
      entryDigest: canonicalSha256(feedbackPayload),
    };

    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: h.decisionRecords.length + 1,
      epoch: runEpoch,
      prevDecisionDigest: h.decisionHeadDigest,
      decisionKind: latestDecision ? latestDecision.payload.decisionKind : "BASELINE_SAFE_FALLBACK",
      chosenExecutionMode: latestDecision ? latestDecision.payload.chosenExecutionMode : "BASELINE_SAFE_FALLBACK",
      confidence: latestDecision ? latestDecision.payload.confidence : 0,
      minConfidenceThreshold: latestDecision ? latestDecision.payload.minConfidenceThreshold : 0,
      minEfficiencyRatioFloor: latestDecision ? latestDecision.payload.minEfficiencyRatioFloor : 0,
      observedEfficiencyRatio: latestDecision ? latestDecision.payload.observedEfficiencyRatio : 0,
      safetyTriggers: latestDecision ? latestDecision.payload.safetyTriggers : [],
      rationale: WORKBENCH_NETWORK_EFFECT_MARKER + canonicalJson(args.persisted),
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests: [feedbackEntry.entryDigest],
      priorTopFamily: latestDecision ? latestDecision.payload.priorTopFamily : null,
      nextTopFamily: latestDecision ? latestDecision.payload.nextTopFamily : "int-sort",
      informedByPriorInstances: latestDecision ? latestDecision.payload.informedByPriorInstances : [],
      rankedPriors: latestDecision ? latestDecision.payload.rankedPriors : [],
      outboundExecuted: false,
      humanApprovalExecuted: false,
      instanceId,
      recordedAt: issuedAt,
    };
    const decisionRecord: DurableDecisionRecord = {
      payload: decisionPayload,
      decisionDigest: canonicalSha256(decisionPayload),
    };
    await this.durableStore.appendFeedbackAndDecision({
      tenantId,
      expectedEpoch: h.currentEpoch,
      feedbackEntry,
      decisionRecord,
    });
  }

  verifyCertificate(
    certificate: WorkbenchNetworkEffectCertificate,
    signingSecret: string
  ): WorkbenchNetworkEffectVerificationResult {
    return verifyWorkbenchNetworkEffectCertificate(certificate, signingSecret);
  }
}

export function verifyWorkbenchNetworkEffectCertificate(
  certificate: WorkbenchNetworkEffectCertificate,
  signingSecret: string
): WorkbenchNetworkEffectVerificationResult {
  const errors: string[] = [];
  const failureCodes: string[] = [];
  const p = certificate.payload;
  const secret = signingSecret.trim();

  const payloadDigestMatch = timingSafeHexEqual(digestOf(p), certificate.payloadDigest);
  if (!payloadDigestMatch) errors.push("payloadDigest mismatch (certificate payload tampered).");
  const signatureMatch = timingSafeHexEqual(hmacSha256Hex(secret, certificate.payloadDigest), certificate.signature);
  if (!signatureMatch) errors.push("HMAC-SHA256 signature mismatch.");

  const inf = p.emergentSelfInfusion;
  const infusionDigestsMatch =
    inf.schema === EMERGENT_SELF_INFUSION_SCHEMA &&
    inf.sources.length === EMERGENT_SELF_SOURCE_ORDER.length &&
    inf.order.length === EMERGENT_SELF_SOURCE_ORDER.length &&
    inf.order.every((id, i) => id === EMERGENT_SELF_SOURCE_ORDER[i]) &&
    inf.sources.every((s, i) => s.sourceId === EMERGENT_SELF_SOURCE_ORDER[i] && sourceDigestOf(s) === s.sourceDigest) &&
    timingSafeHexEqual(infusionDigestOf(inf), inf.infusionDigest) &&
    inf.verifiedSourceCount === inf.sources.filter((s) => s.verified).length;
  if (!infusionDigestsMatch) errors.push("Emergent self() infusion digest mismatch (source binding tampered).");

  const g = p.networkEffectGraph;
  const graphDigestMatch =
    g.schema === WORKBENCH_NETWORK_EFFECT_GRAPH_SCHEMA &&
    timingSafeHexEqual(networkEffectGraphDigestOf(g), g.networkEffectGraphDigest) &&
    g.infusionDigest === inf.infusionDigest;
  if (!graphDigestMatch) errors.push("networkEffectGraphDigest mismatch (graph tampered).");
  const networkEffectGraphDigestMatch = graphDigestMatch && timingSafeHexEqual(p.networkEffectGraphDigest, g.networkEffectGraphDigest);
  if (!networkEffectGraphDigestMatch && graphDigestMatch) errors.push("Certificate networkEffectGraphDigest mismatch.");

  const t = g.telemetry;
  const actorIds = g.actors.map((a) => a.actorId as string);
  const verifiedEdges = g.edges.filter((e) => e.verified).length;
  const maxDirected = g.actors.length * (g.actors.length - 1);
  const expectedCompounding = compoundingExperienceFactorOf({
    actorCount: g.actors.length,
    verifiedDirectedEdgeCount: verifiedEdges,
    coordinationGainRatio: t.coordinationGainRatio,
    verifiedSourceCount: inf.verifiedSourceCount,
    sourceCount: inf.sources.length,
    verifiedSamples: inf.m211TotalVerifiedSamples,
    priorVerifiedSamples: t.priorVerifiedSamples,
  });
  const compoundingOk =
    Math.abs(t.compoundingExperienceFactor - expectedCompounding) < 1e-9 &&
    (t.priorVerifiedSamples === null) === (t.priorCompoundingExperienceFactor === null);
  const proposalsConsistent = g.missingEdgeProposals.every(
    (pr) =>
      pr.overridesGate === false &&
      pr.status === "PROPOSED_NOT_VERIFIED" &&
      (pr.closureStatus === "CLOSED_BY_VERIFIED_INFUSED_EDGE") ===
        g.edges.some((e) => e.from === pr.from && e.to === pr.to && e.verified)
  );
  const telemetryMatch =
    t.actorCount === 5 &&
    g.actors.length === 5 &&
    ENDOGENOUS_ANT_ACTOR_IDS.every((id) => actorIds.includes(id)) &&
    t.verifiedDirectedEdgeCount === verifiedEdges &&
    t.maxDirectedEdges === maxDirected &&
    t.networkDensity === round6(maxDirected > 0 ? verifiedEdges / maxDirected : 0) &&
    t.infusedEdgeCount === g.edges.filter((e) => e.edgeId.startsWith("M226_INFUSED:")).length &&
    t.missingEdgeProposalCount === g.missingEdgeProposals.length &&
    t.openMissingEdgeProposalCount ===
      g.missingEdgeProposals.filter((pr) => pr.closureStatus === "OPEN_AWAITING_VERIFIED_CPU_LIVE_EVIDENCE").length &&
    t.closedMissingEdgeProposalCount ===
      g.missingEdgeProposals.filter((pr) => pr.closureStatus === "CLOSED_BY_VERIFIED_INFUSED_EDGE").length &&
    t.verifiedDirectedEdgeDelta ===
      (t.priorVerifiedDirectedEdgeCount === null ? 0 : verifiedEdges - t.priorVerifiedDirectedEdgeCount) &&
    t.workbenchNetComputeImprovement.metric === NETWORK_EFFECT_CORE_VALUE_METRIC &&
    t.workbenchNetComputeImprovement.substrate === "CPU_LIVE" &&
    t.workbenchNetComputeImprovement.fullCostComponents === 6 &&
    t.workbenchNetComputeImprovement.intSortMedianNetImprovementRatio === inf.m215IntSortMedianNetImprovementRatio &&
    t.workbenchNetComputeImprovement.totalPairedTrials === inf.m215TotalPairedTrials &&
    t.workbenchNetComputeImprovement.totalTrialsPassingParity === inf.m215TotalTrialsPassingParity &&
    compoundingOk &&
    proposalsConsistent &&
    g.selectedNamer === inf.selectedNamer;
  if (!telemetryMatch) errors.push("Network-effect telemetry mismatch (telemetry tampered).");

  const canonicalRootsMatch =
    inf.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
    inf.canonicalArchiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
    inf.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
    inf.canonicalPortableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
    g.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
    g.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
    inf.sources.every((s) => s.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST);
  if (!canonicalRootsMatch) errors.push("Canonical M213 archive root or portable model reference mismatch.");

  const gateNonOverrideValid =
    p.gateNonOverrideInvariant === true &&
    p.gateNonOverrideStatement === NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT &&
    t.gateNonOverrideInvariant === true &&
    t.gateNonOverrideStatement === NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT &&
    p.scopeTag === NETWORK_EFFECT_SCOPE_TAG &&
    t.scopeTag === NETWORK_EFFECT_SCOPE_TAG &&
    g.missingEdgeProposals.every((pr) => pr.overridesGate === false);
  if (!gateNonOverrideValid) errors.push("Gate non-override invariant violated.");

  const lin = p.lineage;
  const expectedLineage = networkEffectLineageDigestOf({
    runSeq: lin.runSeq,
    networkEffectGraphDigest: g.networkEffectGraphDigest,
    infusionDigest: inf.infusionDigest,
    prevLineageDigest: lin.prevLineageDigest,
    prevRunCertificateDigest: lin.prevRunCertificateDigest,
    m202EpochBefore: lin.ledger.m202EpochBefore,
    m202DecisionHeadDigestBefore: lin.ledger.m202DecisionHeadDigestBefore,
  });
  const lineageMatch = timingSafeHexEqual(expectedLineage, lin.networkEffectLineageDigest);
  if (!lineageMatch) errors.push("networkEffectLineageDigest mismatch (lineage tampered).");

  const genesisOk =
    lin.runSeq !== 1 ||
    (lin.prevLineageDigest === NETWORK_EFFECT_LINEAGE_GENESIS_DIGEST &&
      lin.prevRunCertificateDigest === NETWORK_EFFECT_LINEAGE_GENESIS_DIGEST);
  const lineageReplayDetected =
    !genesisOk ||
    lin.runSeq !== lin.priorRunCount + 1 ||
    lin.priorRunCertificateDigests.length !== lin.priorRunCount ||
    (lin.priorRunCount > 0 && lin.prevRunCertificateDigest !== lin.priorRunCertificateDigests[lin.priorRunCount - 1]) ||
    lin.lineageContinuous !== true ||
    lin.ledger.m202EpochAfter <= lin.ledger.m202EpochBefore ||
    lin.ledger.m202EpochAfterComposedSources < lin.ledger.m202EpochBefore;
  if (lineageReplayDetected) {
    failureCodes.push(LINEAGE_REPLAY_DETECTED);
    errors.push("Lineage replay or stale epoch detected.");
  }

  const verticalSeparationValid =
    p.verticalId === FRONT_DOOR_VERTICAL &&
    p.vertical === FRONT_DOOR_VERTICAL &&
    p.frontPageCommercialVertical === FRONT_PAGE_COMMERCIAL_VERTICAL &&
    lin.ledger.m202StorageVerticalId === FRONT_DOOR_VERTICAL;
  if (!verticalSeparationValid) errors.push("Vertical separation invalid.");

  const annexIsolationValid = annexIsolated(p.virtualSiliconAnnex);
  if (!annexIsolationValid) errors.push("Virtual Silicon annex isolation invalid.");

  const truthBoundariesValid =
    p.schema === WORKBENCH_NETWORK_EFFECT_CERTIFICATE_SCHEMA &&
    p.contract === WORKBENCH_NETWORK_EFFECT_CONTRACT &&
    p.commercialSafety.billingMutationExecuted === false &&
    p.commercialSafety.stripeWritesExecuted === false &&
    p.commercialSafety.outboundExecuted === false &&
    p.commercialSafety.huggingFaceWritesExecuted === false &&
    JSON.stringify(p.honestBoundaries) === JSON.stringify(HONEST_BOUNDARIES) &&
    p.boundaryStrip === BOUNDARY_STRIP;
  if (!truthBoundariesValid) errors.push("Truth boundaries invalid.");

  const valid =
    payloadDigestMatch &&
    signatureMatch &&
    infusionDigestsMatch &&
    graphDigestMatch &&
    networkEffectGraphDigestMatch &&
    telemetryMatch &&
    canonicalRootsMatch &&
    gateNonOverrideValid &&
    lineageMatch &&
    !lineageReplayDetected &&
    verticalSeparationValid &&
    annexIsolationValid &&
    truthBoundariesValid;

  return {
    valid,
    payloadDigestMatch,
    signatureMatch,
    infusionDigestsMatch,
    graphDigestMatch,
    networkEffectGraphDigestMatch,
    telemetryMatch,
    canonicalRootsMatch,
    gateNonOverrideValid,
    lineageMatch,
    lineageReplayDetected,
    verticalSeparationValid,
    annexIsolationValid,
    truthBoundariesValid,
    failureCodes,
    errors,
  };
}

export function renderWorkbenchNetworkEffectMarkdown(certificate: WorkbenchNetworkEffectCertificate): string {
  const p = certificate.payload;
  const g = p.networkEffectGraph;
  const t = g.telemetry;
  const inf = p.emergentSelfInfusion;
  const lines = [
    "# M226 Workbench Network-Effect & Endogenous ANT Infusion",
    "",
    "- **Contract:** `" + p.contract + "`",
    "- **Certificate:** `" + p.certificateId + "` | tenant `" + p.tenantId + "` | vertical `" + p.vertical + "`",
    "- **Scope tag:** `" + p.scopeTag + "`",
    "- **Emergent self() sources verified:** " + String(inf.verifiedSourceCount) + "/" + String(inf.sources.length),
    "- **Archive root:** `" + inf.archiveRootDigest + "` | portable model ref `" + inf.portableModelRefDigest + "` (`" + inf.selectedNamer + "`)",
    "- **Actors:** " + g.actors.map((a) => a.label).join(", "),
    "- **Verified directed edges:** " + String(t.verifiedDirectedEdgeCount) + " (infused " + String(t.infusedEdgeCount) + ") | density " + String(t.networkDensity),
    "- **Missing-edge proposals:** " + String(t.missingEdgeProposalCount) + " (closed " + String(t.closedMissingEdgeProposalCount) + ", open " + String(t.openMissingEdgeProposalCount) + ")",
    "- **Compounding experience factor:** " + String(t.compoundingExperienceFactor) + " | coordination gain " + String(t.coordinationGainRatio),
    "- **Workbench net compute improvement:** int-sort " + String(t.workbenchNetComputeImprovement.intSortMedianNetImprovementRatio) + "x | M172 parity " + String(t.workbenchNetComputeImprovement.totalTrialsPassingParity) + "/" + String(t.workbenchNetComputeImprovement.totalPairedTrials),
    "- **gateNonOverrideInvariant:** " + String(p.gateNonOverrideInvariant),
    "- **networkEffectGraphDigest:** `" + p.networkEffectGraphDigest + "`",
    "- **Lineage:** run " + String(p.lineage.runSeq) + " | M202 epoch " + String(p.lineage.ledger.m202EpochBefore) + " -> " + String(p.lineage.ledger.m202EpochAfter),
    "",
  ];
  if (p.virtualSiliconAnnex !== null) {
    lines.push("Optional Virtual Silicon annex: `SIMULATION_ONLY`, `evidenceOnly: true`, `" + p.virtualSiliconAnnex.physicalBoardStatus + "`", "");
  }
  lines.push("## Honest Boundaries", "", "- " + p.boundaryStrip);
  return lines.join("\n");
}

