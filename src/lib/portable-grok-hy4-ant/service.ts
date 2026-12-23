/**
 * M218 - Portable Grok/Hy4 Topological Recursive self() Reference &
 * Endogenous Actor Network Theory (ANT) Service
 * Contract: aethel.portable-grok-hy4-ant/1
 *
 * Stages:
 *   1. COMPUTE_SILICON vertical admission, portable namer, license and cycle validation
 *   2. M202 SQL ledger integrity check (409 LEDGER_TAMPER_DETECTED) and prior
 *      M218 ANT / recursive-self lineage hydration across cold restarts
 *   3. M214 multi-cycle CPU_LIVE recursive self() proof (M213 HF founder-z anchor +
 *      M211 pool + M210 selector + M212 Marketplace provenance)
 *   4. Portable Grok/Hy4 model reference profile (deterministic digest)
 *   5. Endogenous ANT graph: Control A, Actor Network N, Workbench B,
 *      Memory Archive M, Marketplace Registry K; measured Workbench network effect
 *   6. Seal HMAC-SHA256 PortableGrokHy4AntCertificate and persist lineage in M202 SQL
 */
import {
  DURABLE_DECISION_RECORD_SCHEMA,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DURABLE_FEEDBACK_ENTRY_SCHEMA,
  DurableFeedbackDecisionStore,
  canonicalSha256,
  type DurableDecisionPayload,
  type DurableDecisionRecord,
  type DurableFeedbackEntry,
  type DurableFeedbackEntryPayload,
} from "../durable-feedback-decisions";
import type { HfReadOnlyFetch } from "../hf-topological-anchor/service";
import {
  RecursiveSelfGlobalError,
  RecursiveSelfGlobalProofService,
} from "../recursive-self-global-proof";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ANT_GATE_NON_OVERRIDE_INVARIANT,
  ANT_LINEAGE_GENESIS_DIGEST,
  ANT_SCOPE_TAG,
  BOUNDARY_STRIP,
  DEFAULT_DESIGN_LICENSE,
  ENDOGENOUS_ANT_GRAPH_SCHEMA,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  PORTABLE_GROK_HY4_ANT_CERTIFICATE_SCHEMA,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  VALID_DESIGN_LICENSES,
  antGraphSealFields,
  buildPortableModelProfile,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  isPortableModelNamer,
  omitField,
  portableModelProfileSealFields,
  round6,
  timingSafeHexEqual,
  type AntActor,
  type AntActorId,
  type AntEdge,
  type AntMissingEdgeProposal,
  type CpuFamilyId,
  type EndogenousAntGraph,
  type EndogenousAntGraphSealFields,
  type FlywheelDesignLicenseId,
  type PortableAntLineage,
  type PortableGrokHy4AntCertificate,
  type PortableGrokHy4AntCertificatePayload,
  type PortableGrokHy4AntVerificationResult,
  type PortableModelNamer,
  type PortableModelSelection,
  type PortableRecursiveSelfAnchor,
  type RecursiveSelfGlobalCertificate,
  type WorkbenchNetworkEffect,
} from "./contract";
import { canonicalJson } from "./contract";

export type PortableGrokHy4AntErrorCode =
  | "VERTICAL_SEPARATION_VIOLATION"
  | "INVALID_REQUEST"
  | "INVALID_NAMER"
  | "INVALID_LICENSE_ID"
  | "INVALID_RESOLUTION_MODE"
  | "INVALID_CYCLE_COUNT"
  | "SIGNING_SECRET_REQUIRED"
  | "UPSTREAM_STAGE_FAILED";

export class PortableGrokHy4AntError extends Error {
  readonly code: PortableGrokHy4AntErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: PortableGrokHy4AntErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "PortableGrokHy4AntError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunPortableGrokHy4AntInput {
  readonly tenantId: string;
  readonly vertical?: string;
  readonly verticalId?: string;
  readonly instanceId?: string;
  readonly namer?: string;
  readonly workloadFamilies?: readonly CpuFamilyId[];
  readonly trialsPerFamily?: number;
  readonly repeatsOverride?: number;
  readonly seedBase?: number;
  readonly cycles?: number;
  readonly licenseId?: string;
  readonly resolutionMode?: string;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly signingSecret: string;
}

export interface RunPortableGrokHy4AntOutput {
  readonly certificate: PortableGrokHy4AntCertificate;
  readonly markdown: string;
}

export const PORTABLE_ANT_LINEAGE_MARKER = "M218_PORTABLE_GROK_HY4_ANT:" as const;

interface PersistedAntRunEntry {
  readonly runSeq: number;
  readonly certificateDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly lineageDigest: string;
  readonly prevLineageDigest: string;
  readonly antGraphDigest: string;
  readonly recursiveSelfRootDigest: string;
  readonly portableModelRefDigest: string;
  readonly verifiedEdgeCount: number;
  readonly instanceId: string;
}

function isValidLicenseId(value: string): value is FlywheelDesignLicenseId {
  return (VALID_DESIGN_LICENSES as readonly string[]).includes(value);
}

function mapUpstreamError(err: unknown): unknown {
  if (err instanceof RecursiveSelfGlobalError) {
    const code: PortableGrokHy4AntErrorCode =
      err.code === "VERTICAL_SEPARATION_VIOLATION"
        ? "VERTICAL_SEPARATION_VIOLATION"
        : err.code === "INVALID_LICENSE_ID"
          ? "INVALID_LICENSE_ID"
          : err.code === "INVALID_RESOLUTION_MODE"
            ? "INVALID_RESOLUTION_MODE"
            : err.code === "INVALID_CYCLE_COUNT"
              ? "INVALID_CYCLE_COUNT"
              : err.code === "SIGNING_SECRET_REQUIRED"
                ? "SIGNING_SECRET_REQUIRED"
                : "UPSTREAM_STAGE_FAILED";
    return new PortableGrokHy4AntError(code, "M214 recursive self() global proof: " + err.message, err.httpStatus, {
      stage: "M214",
      upstreamCode: err.code,
      ...err.detail,
    });
  }
  return err;
}

function parsePersistedRuns(
  decisionRecords: readonly DurableDecisionRecord[]
): PersistedAntRunEntry[] {
  const entries: PersistedAntRunEntry[] = [];
  for (const rec of decisionRecords) {
    const rationale = rec.payload.rationale;
    if (!rationale.startsWith(PORTABLE_ANT_LINEAGE_MARKER)) continue;
    const parsed: unknown = JSON.parse(rationale.slice(PORTABLE_ANT_LINEAGE_MARKER.length));
    if (typeof parsed !== "object" || parsed === null) continue;
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.runSeq === "number" &&
      typeof obj.certificateDigest === "string" &&
      typeof obj.prevRunCertificateDigest === "string" &&
      typeof obj.lineageDigest === "string" &&
      typeof obj.prevLineageDigest === "string" &&
      typeof obj.antGraphDigest === "string" &&
      typeof obj.recursiveSelfRootDigest === "string" &&
      typeof obj.portableModelRefDigest === "string" &&
      typeof obj.verifiedEdgeCount === "number" &&
      typeof obj.instanceId === "string"
    ) {
      entries.push({
        runSeq: obj.runSeq,
        certificateDigest: obj.certificateDigest,
        prevRunCertificateDigest: obj.prevRunCertificateDigest,
        lineageDigest: obj.lineageDigest,
        prevLineageDigest: obj.prevLineageDigest,
        antGraphDigest: obj.antGraphDigest,
        recursiveSelfRootDigest: obj.recursiveSelfRootDigest,
        portableModelRefDigest: obj.portableModelRefDigest,
        verifiedEdgeCount: obj.verifiedEdgeCount,
        instanceId: obj.instanceId,
      });
    }
  }
  return entries.sort((a, b) => a.runSeq - b.runSeq);
}

export function lineageDigestOf(fields: {
  readonly runSeq: number;
  readonly prevLineageDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly recursiveSelfRootDigest: string;
  readonly antGraphDigest: string;
  readonly portableModelRefDigest: string;
  readonly archiveRootDigest: string;
}): string {
  return digestOf({
    runSeq: fields.runSeq,
    prevLineageDigest: fields.prevLineageDigest,
    prevRunCertificateDigest: fields.prevRunCertificateDigest,
    recursiveSelfRootDigest: fields.recursiveSelfRootDigest,
    antGraphDigest: fields.antGraphDigest,
    portableModelRefDigest: fields.portableModelRefDigest,
    archiveRootDigest: fields.archiveRootDigest,
  });
}

export function recursiveSelfRootDigestOf(cert: RecursiveSelfGlobalCertificate): string {
  const p = cert.payload;
  return digestOf({
    m214CertificateDigest: cert.payloadDigest,
    archiveRootDigest: p.archiveRootDigest,
    triPillarDigest: p.triPillarBinding.triPillarDigest,
    finalRecursiveSelfDigest: p.chainSummary.finalRecursiveSelfDigest,
    cycleDigests: p.chainSummary.cycleDigests,
  });
}

interface AntGraphBuildInput {
  readonly m214: RecursiveSelfGlobalCertificate;
  readonly portableModelRefDigest: string;
  readonly selectedNamer: PortableModelNamer;
  readonly recursiveSelfRootDigest: string;
  readonly priorVerifiedEdgeCount: number | null;
}

export function buildEndogenousAntGraph(input: AntGraphBuildInput): EndogenousAntGraph {
  const mp = input.m214.payload;
  const archiveRootDigest = mp.archiveRootDigest;
  const mem = mp.memoryPillar;
  const model = mp.modelPillar;
  const market = mp.marketplacePillar;

  const actors: AntActor[] = [
    {
      actorId: "CONTROL_A",
      label: "Control A",
      role: "Orchestrator namer of y using the portable Grok/Hy4 model reference; proposes the next y.",
      stackBinding: "portable-grok-hy4-model-reference:" + input.selectedNamer,
      bindingDigest: digestOf({ portableModelRefDigest: input.portableModelRefDigest, namer: input.selectedNamer }),
    },
    {
      actorId: "ACTOR_NETWORK_N",
      label: "Actor Network N",
      role: "Endogenous graph of actors, edges and missing-edge proposals; context for A, never a controller.",
      stackBinding: "endogenous-actor-network",
      bindingDigest: digestOf({ triPillarDigest: mp.triPillarBinding.triPillarDigest }),
    },
    {
      actorId: "WORKBENCH_B",
      label: "Workbench B",
      role: "Paired CPU_LIVE execution returning z, verified by the independent M172 bit-exact oracle.",
      stackBinding: "M214 CPU_LIVE recursive self() model pillar",
      bindingDigest: model.modelPillarDigest,
    },
    {
      actorId: "MEMORY_ARCHIVE_M",
      label: "Memory Archive M",
      role: "M202 SQL durable ledger + M211 zero-leakage anonymized verified experience pool + read-only shiyan-dap/founder-z archive.",
      stackBinding: "M202 + M211 + shiyan-dap/founder-z",
      bindingDigest: mem.memoryPillarDigest,
    },
    {
      actorId: "MARKETPLACE_REGISTRY_K",
      label: "Marketplace Registry K",
      role: "M212 Reusable Design Network publication and cryptographic fork-lineage provenance.",
      stackBinding: "M212 design network",
      bindingDigest: market.marketplacePillarDigest,
    },
  ];

  const parityOk = model.allBitExactParity && mp.cycles.every((c) => c.allBitExactParity);
  const fullCostOk =
    model.allTrialsFullCostVerified && mp.cycles.every((c) => c.allTrialsFullCostVerified);
  const edge = (
    from: AntActorId,
    to: AntActorId,
    kind: AntEdge["kind"],
    verified: boolean,
    evidence: unknown
  ): AntEdge => ({
    edgeId: from + "->" + to + ":" + kind,
    from,
    to,
    kind,
    verified,
    evidenceDigest: digestOf(evidence),
  });

  const edges: AntEdge[] = [
    edge("CONTROL_A", "WORKBENCH_B", "NAMES_Y", parityOk && mp.cycles.length > 0, {
      namer: input.selectedNamer,
      cycles: mp.cycles.map((c) => c.recursiveSelfDigest),
    }),
    edge("WORKBENCH_B", "CONTROL_A", "VERIFIES_BIT_EXACT", parityOk && fullCostOk, {
      totalPairedTrials: model.totalPairedTrials,
      totalTrialsPassingParity: model.totalTrialsPassingParity,
    }),
    edge("ACTOR_NETWORK_N", "CONTROL_A", "INFORMS_CONTEXT", true, {
      invariant: ANT_GATE_NON_OVERRIDE_INVARIANT,
    }),
    edge(
      "CONTROL_A",
      "ACTOR_NETWORK_N",
      "PROPOSES_NEXT_Y",
      mp.chainSummary.chainContinuous && mp.chainSummary.advancedBeyondStart,
      { chainSummary: mp.chainSummary }
    ),
    edge("WORKBENCH_B", "MEMORY_ARCHIVE_M", "RECORDS_VERIFIED_OUTCOME", parityOk && mem.m202PersistedEpoch > mem.m202PriorEpoch, {
      m202PersistedEpoch: mem.m202PersistedEpoch,
      feedbackHead: mem.m202FeedbackHeadDigest,
    }),
    edge(
      "MEMORY_ARCHIVE_M",
      "CONTROL_A",
      "SUPPLIES_VERIFIED_PRIOR",
      mem.m211ZeroTenantLeakagePassed && mem.anonymizedPoolVerifiedSamples >= 0,
      { poolHead: mem.anonymizedPoolHeadDigest, samples: mem.anonymizedPoolVerifiedSamples }
    ),
    edge("MEMORY_ARCHIVE_M", "ACTOR_NETWORK_N", "ANCHORS_ARCHIVE_ROOT", mem.archiveReadOnly === true && archiveRootDigest === mp.archiveReference.archiveRootDigest, {
      archiveRootDigest,
    }),
    edge("WORKBENCH_B", "MARKETPLACE_REGISTRY_K", "PUBLISHES_DESIGN_PROVENANCE", market.lineageValid, {
      designDigest: market.designDigest,
      designProvenanceDigest: market.designProvenanceDigest,
    }),
    edge("MARKETPLACE_REGISTRY_K", "MEMORY_ARCHIVE_M", "REFERENCES_DESIGN_LINEAGE", market.lineageValid && market.lineageDigests.length > 0, {
      lineageDigests: market.lineageDigests,
    }),
    edge("MEMORY_ARCHIVE_M", "WORKBENCH_B", "EXECUTES_PAIRED_CPU_LIVE", parityOk, {
      cycleDossierDigests: model.cycleDossierDigests,
    }),
  ];

  const missingEdgeProposals: AntMissingEdgeProposal[] = [
    {
      proposalId: "MARKETPLACE_REGISTRY_K->CONTROL_A:DESIGN_REUSE_PRIOR",
      from: "MARKETPLACE_REGISTRY_K",
      to: "CONTROL_A",
      rationale:
        "Marketplace design lineage could inform Control A priors directly; not yet wired as a verified edge and subject to the same acceptance gates.",
      status: "PROPOSED_NOT_VERIFIED",
      overridesGate: false,
    },
    {
      proposalId: "ACTOR_NETWORK_N->MARKETPLACE_REGISTRY_K:MISSING_DESIGN_HANDOFF",
      from: "ACTOR_NETWORK_N",
      to: "MARKETPLACE_REGISTRY_K",
      rationale:
        "Actor network missing-edge proposal: a documented handoff from N to the Marketplace registry is not yet verified.",
      status: "PROPOSED_NOT_VERIFIED",
      overridesGate: false,
    },
  ];

  const actorCount = actors.length;
  const verifiedEdgeCount = edges.filter((e) => e.verified).length;
  const candidateEdgeCount = edges.length + missingEdgeProposals.length;
  const maxDirected = actorCount * (actorCount - 1);
  const finalOutcomes = model.finalCycleFamilyOutcomes;
  const ratios = finalOutcomes.map((o) => o.medianNetImprovementRatio).filter((v) => Number.isFinite(v));
  const coordinationGainRatio =
    ratios.length === 0 ? 1 : round6(ratios.reduce((a, b) => a + b, 0) / ratios.length);

  const networkEffect: WorkbenchNetworkEffect = {
    actorCount,
    candidateEdgeCount,
    verifiedEdgeCount,
    missingEdgeProposals: missingEdgeProposals.length,
    networkDensity: round6(verifiedEdgeCount / maxDirected),
    priorVerifiedEdgeCount: input.priorVerifiedEdgeCount,
    verifiedEdgeDelta:
      input.priorVerifiedEdgeCount === null ? 0 : verifiedEdgeCount - input.priorVerifiedEdgeCount,
    cpuLiveVerifiedValueFamilyCount: model.verifiedValueFamilies.length,
    cpuLiveIntSortMedianNetImprovementRatio: model.intSortFinalMedianNetImprovementRatio,
    coordinationGainRatio,
    coordinationGainBasis: "CPU_LIVE_MEAN_MEDIAN_NET_IMPROVEMENT_RATIO_FINAL_RECURSIVE_CYCLE",
    gateNonOverrideInvariant: true,
    gateNonOverrideStatement: ANT_GATE_NON_OVERRIDE_INVARIANT,
    scopeTag: ANT_SCOPE_TAG,
  };

  const seal: EndogenousAntGraphSealFields = {
    schema: ENDOGENOUS_ANT_GRAPH_SCHEMA,
    actors,
    edges,
    missingEdgeProposals,
    networkEffect,
    portableModelRefDigest: input.portableModelRefDigest,
    archiveRootDigest,
    recursiveSelfRootDigest: input.recursiveSelfRootDigest,
  };
  return { ...seal, antGraphDigest: digestOf(antGraphSealFields(seal)) };
}

export class PortableGrokHy4AntService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly defaultInstanceId: string;
  readonly m214Service: RecursiveSelfGlobalProofService;

  constructor(
    durableStore: DurableFeedbackDecisionStore,
    defaultInstanceId = "m218-portable-ant-instance",
    fetchImpl?: HfReadOnlyFetch
  ) {
    this.durableStore = durableStore;
    this.defaultInstanceId = defaultInstanceId;
    this.m214Service = new RecursiveSelfGlobalProofService(durableStore, defaultInstanceId, fetchImpl);
  }

  async runPortableGrokHy4Ant(
    input: RunPortableGrokHy4AntInput
  ): Promise<RunPortableGrokHy4AntOutput> {
    const tenantId = input.tenantId.trim();
    if (tenantId.length === 0) {
      throw new PortableGrokHy4AntError("INVALID_REQUEST", "tenantId is required.", 400);
    }

    const declaredVertical = (input.verticalId ?? input.vertical ?? FRONT_DOOR_VERTICAL).trim();
    if (declaredVertical !== FRONT_DOOR_VERTICAL) {
      throw new PortableGrokHy4AntError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M218 portable Grok/Hy4 ANT serves only COMPUTE_SILICON; received vertical '" +
          declaredVertical +
          "'.",
        400,
        { receivedVertical: declaredVertical, requiredVertical: FRONT_DOOR_VERTICAL }
      );
    }

    let selection: PortableModelSelection;
    if (input.namer === undefined) {
      selection = {
        requestedNamer: null,
        selectedNamer: "grok_bot",
        selectionSource: "DEFAULT_PORTABLE_NAMER",
        dropInCompatible: true,
      };
    } else if (isPortableModelNamer(input.namer)) {
      selection = {
        requestedNamer: input.namer,
        selectedNamer: input.namer,
        selectionSource: "REQUESTED_PORTABLE_NAMER",
        dropInCompatible: true,
      };
    } else {
      throw new PortableGrokHy4AntError(
        "INVALID_NAMER",
        "namer must be one of the portable model family grok_fast, hy4_deep, grok_bot.",
        400,
        { receivedNamer: input.namer, allowedNamers: ["grok_fast", "hy4_deep", "grok_bot"] }
      );
    }

    const rawLicense = input.licenseId ?? DEFAULT_DESIGN_LICENSE;
    if (!isValidLicenseId(rawLicense)) {
      throw new PortableGrokHy4AntError(
        "INVALID_LICENSE_ID",
        "licenseId must be one of " + VALID_DESIGN_LICENSES.join(", ") + ".",
        400,
        { receivedLicenseId: rawLicense, allowedLicenses: VALID_DESIGN_LICENSES }
      );
    }

    if (input.cycles !== undefined) {
      const c = input.cycles;
      if (!Number.isInteger(c) || c < MIN_RECURSIVE_CYCLES || c > MAX_RECURSIVE_CYCLES) {
        throw new PortableGrokHy4AntError(
          "INVALID_CYCLE_COUNT",
          "cycles must be an integer between " + String(MIN_RECURSIVE_CYCLES) + " and " + String(MAX_RECURSIVE_CYCLES) + ".",
          400,
          { receivedCycles: c }
        );
      }
    }

    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new PortableGrokHy4AntError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to seal M218 portable Grok/Hy4 ANT certificates.",
        503
      );
    }

    const instanceId = (input.instanceId ?? this.defaultInstanceId).trim() || this.defaultInstanceId;

    // Stage 2: M202 integrity + prior M218 lineage (409 on tamper before any work).
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);
    const priorRuns = parsePersistedRuns(hydratedBefore.decisionRecords);
    const runSeq = priorRuns.length + 1;
    const lastPrior = priorRuns.length > 0 ? priorRuns[priorRuns.length - 1] : null;
    const prevRunCertificateDigest = lastPrior ? lastPrior.certificateDigest : ANT_LINEAGE_GENESIS_DIGEST;
    const prevLineageDigest = lastPrior ? lastPrior.lineageDigest : ANT_LINEAGE_GENESIS_DIGEST;
    const priorVerifiedEdgeCount = lastPrior ? lastPrior.verifiedEdgeCount : null;

    // Stage 3: M214 multi-cycle CPU_LIVE recursive self() proof.
    let m214Result;
    try {
      m214Result = await this.m214Service.runRecursiveSelfGlobal({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId,
        workloadFamilies: input.workloadFamilies,
        trialsPerFamily: input.trialsPerFamily,
        repeatsOverride: input.repeatsOverride,
        seedBase: input.seedBase,
        cycles: input.cycles,
        licenseId: rawLicense,
        resolutionMode: input.resolutionMode,
        includeVirtualSiliconAnnex: input.includeVirtualSiliconAnnex === true,
        signingSecret,
      });
    } catch (err: unknown) {
      throw mapUpstreamError(err);
    }
    const m214 = m214Result.certificate;
    const m214Verification = this.m214Service.verifyCertificate(m214, signingSecret);
    const mp = m214.payload;
    const archiveRootDigest = mp.archiveRootDigest;

    // Stage 4: portable Grok/Hy4 model reference.
    const portableModelProfile = buildPortableModelProfile();
    const portableModelRefDigest = portableModelProfile.portableModelRefDigest;

    // Stage 5: endogenous ANT graph.
    const recursiveSelfRootDigest = recursiveSelfRootDigestOf(m214);
    const endogenousAntGraph = buildEndogenousAntGraph({
      m214,
      portableModelRefDigest,
      selectedNamer: selection.selectedNamer,
      recursiveSelfRootDigest,
      priorVerifiedEdgeCount,
    });

    const model = mp.modelPillar;
    const recursiveSelfAnchor: PortableRecursiveSelfAnchor = {
      recursiveSelfContract: RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
      m214CertificateDigest: m214.payloadDigest,
      m214CertificateValid: m214Verification.valid,
      m214RunSeq: mp.runSeq,
      archiveRootDigest,
      datasetRepo: HF_DATASET_REPO,
      hfAnchorContract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
      archiveReadOnly: true,
      archiveResolutionMode: mp.archiveReference.resolutionMode,
      memoryPillarDigest: mp.memoryPillar.memoryPillarDigest,
      modelPillarDigest: model.modelPillarDigest,
      marketplacePillarDigest: mp.marketplacePillar.marketplacePillarDigest,
      triPillarDigest: mp.triPillarBinding.triPillarDigest,
      marketplaceDesignProvenanceDigest: mp.marketplacePillar.designProvenanceDigest,
      marketplaceDesignDigest: mp.marketplacePillar.designDigest,
      marketplaceForkDepth: mp.marketplacePillar.forkDepth,
      marketplaceLineageValid: mp.marketplacePillar.lineageValid,
      cycleCount: mp.cycles.length,
      finalRecursiveSelfDigest: mp.chainSummary.finalRecursiveSelfDigest,
      chainContinuous: mp.chainSummary.chainContinuous,
      substrate: "CPU_LIVE",
      totalPairedTrials: model.totalPairedTrials,
      totalTrialsPassingParity: model.totalTrialsPassingParity,
      allBitExactParity: model.allBitExactParity,
      allTrialsFullCostVerified: model.allTrialsFullCostVerified,
      fullCostComponents: 6,
      netRegretProtectedAcrossCycles: mp.netRegretProtectedAcrossCycles,
      intSortFinalMedianNetImprovementRatio: model.intSortFinalMedianNetImprovementRatio,
      verifiedValueFamilies: model.verifiedValueFamilies,
      baselineRetainedFamilies: model.baselineRetainedFamilies,
      calibrationTrajectoryStatus: mp.calibrationTrajectory.status,
      m211ZeroTenantLeakagePassed: mp.memoryPillar.m211ZeroTenantLeakagePassed,
      recursiveSelfRootDigest,
      m214Certificate: m214,
    };

    const hydratedMid = await this.durableStore.loadTenantState(tenantId);
    const latestFeedback = hydratedMid.feedbackEntries[hydratedMid.feedbackEntries.length - 1];
    const latestDecision = hydratedMid.decisionRecords[hydratedMid.decisionRecords.length - 1];
    if (!latestFeedback || !latestDecision) {
      throw new PortableGrokHy4AntError(
        "INVALID_REQUEST",
        "Composed stages did not persist M202 durable feedback and decision records.",
        500
      );
    }
    const runEpoch = hydratedMid.currentEpoch + 1;
    const issuedAt = new Date().toISOString();

    const lineageDigest = lineageDigestOf({
      runSeq,
      prevLineageDigest,
      prevRunCertificateDigest,
      recursiveSelfRootDigest,
      antGraphDigest: endogenousAntGraph.antGraphDigest,
      portableModelRefDigest,
      archiveRootDigest,
    });
    const priorInstances = new Set(priorRuns.map((r) => r.instanceId));
    const lineageContinuous =
      priorRuns.length === 0
        ? prevRunCertificateDigest === ANT_LINEAGE_GENESIS_DIGEST &&
          prevLineageDigest === ANT_LINEAGE_GENESIS_DIGEST
        : prevRunCertificateDigest === priorRuns[priorRuns.length - 1].certificateDigest &&
          prevLineageDigest === priorRuns[priorRuns.length - 1].lineageDigest &&
          priorRuns.every(
            (r, i) =>
              r.runSeq === i + 1 &&
              r.prevRunCertificateDigest ===
                (i === 0 ? ANT_LINEAGE_GENESIS_DIGEST : priorRuns[i - 1].certificateDigest) &&
              r.prevLineageDigest ===
                (i === 0 ? ANT_LINEAGE_GENESIS_DIGEST : priorRuns[i - 1].lineageDigest) &&
              r.portableModelRefDigest === portableModelRefDigest
          );

    const lineage: PortableAntLineage = {
      runSeq,
      prevRunCertificateDigest,
      prevLineageDigest,
      lineageDigest,
      priorRunCount: priorRuns.length,
      priorRunCertificateDigests: priorRuns.map((r) => r.certificateDigest),
      coldRestartHydrated: priorRuns.length > 0 && !priorInstances.has(instanceId),
      lineageContinuous,
      priorVerifiedEdgeCount,
      m202EpochBefore: hydratedBefore.currentEpoch,
      m202EpochAfter: runEpoch,
      m202FeedbackHeadDigest: hydratedMid.feedbackHeadDigest,
      m202DecisionHeadDigest: hydratedMid.decisionHeadDigest,
    };

    const payload: PortableGrokHy4AntCertificatePayload = {
      schema: PORTABLE_GROK_HY4_ANT_CERTIFICATE_SCHEMA,
      contract: PORTABLE_GROK_HY4_ANT_CONTRACT,
      certificateId:
        "m218-" + tenantId + "-run" + String(runSeq) + "-" + digestOf({ tenantId, runSeq, lineageDigest }).slice(0, 12),
      tenantId,
      verticalId: FRONT_DOOR_VERTICAL,
      instanceId,
      issuedAt,
      portableModelProfile,
      portableModelSelection: selection,
      recursiveSelfAnchor,
      endogenousAntGraph,
      lineage,
      virtualSiliconAnnex: mp.virtualSiliconAnnex,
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
    const certificate: PortableGrokHy4AntCertificate = deepFreeze({ payload, payloadDigest, signature });

    // Stage 6: persist M218 lineage in M202 SQL.
    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: hydratedMid.feedbackEntries.length + 1,
      epoch: runEpoch,
      prevEntryDigest: hydratedMid.feedbackHeadDigest,
      sourceReceiptDigest: payloadDigest,
      substrate: "CPU_LIVE",
      metric: latestFeedback.payload.metric,
      allBitExactParity: model.allBitExactParity,
      totalVerifiedOutcomes: latestFeedback.payload.totalVerifiedOutcomes,
      totalBaselineComputeMs: latestFeedback.payload.totalBaselineComputeMs,
      totalOptimizedComputeMs: latestFeedback.payload.totalOptimizedComputeMs,
      baselineOutcomesPerSec: latestFeedback.payload.baselineOutcomesPerSec,
      optimizedOutcomesPerSec: latestFeedback.payload.optimizedOutcomesPerSec,
      efficiencyRatio: latestFeedback.payload.efficiencyRatio,
      familyMeasurements: latestFeedback.payload.familyMeasurements,
      instanceId,
      recordedAt: issuedAt,
    };
    const feedbackEntry: DurableFeedbackEntry = {
      payload: feedbackPayload,
      entryDigest: canonicalSha256(feedbackPayload),
    };

    const persistedEntry: PersistedAntRunEntry = {
      runSeq,
      certificateDigest: payloadDigest,
      prevRunCertificateDigest,
      lineageDigest,
      prevLineageDigest,
      antGraphDigest: endogenousAntGraph.antGraphDigest,
      recursiveSelfRootDigest,
      portableModelRefDigest,
      verifiedEdgeCount: endogenousAntGraph.networkEffect.verifiedEdgeCount,
      instanceId,
    };
    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: hydratedMid.decisionRecords.length + 1,
      epoch: runEpoch,
      prevDecisionDigest: hydratedMid.decisionHeadDigest,
      decisionKind: latestDecision.payload.decisionKind,
      chosenExecutionMode: latestDecision.payload.chosenExecutionMode,
      confidence: latestDecision.payload.confidence,
      minConfidenceThreshold: latestDecision.payload.minConfidenceThreshold,
      minEfficiencyRatioFloor: latestDecision.payload.minEfficiencyRatioFloor,
      observedEfficiencyRatio: latestDecision.payload.observedEfficiencyRatio,
      safetyTriggers: latestDecision.payload.safetyTriggers,
      rationale: PORTABLE_ANT_LINEAGE_MARKER + canonicalJson(persistedEntry),
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests: [feedbackEntry.entryDigest],
      priorTopFamily: latestDecision.payload.priorTopFamily,
      nextTopFamily: latestDecision.payload.nextTopFamily,
      informedByPriorInstances: latestDecision.payload.informedByPriorInstances,
      rankedPriors: latestDecision.payload.rankedPriors,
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
      expectedEpoch: hydratedMid.currentEpoch,
      feedbackEntry,
      decisionRecord,
    });

    return { certificate, markdown: renderPortableGrokHy4AntMarkdown(certificate) };
  }

  verifyCertificate(
    certificate: PortableGrokHy4AntCertificate,
    signingSecret: string
  ): PortableGrokHy4AntVerificationResult {
    return verifyPortableGrokHy4AntCertificate(certificate, signingSecret, (c) =>
      this.m214Service.verifyCertificate(c, signingSecret).valid
    );
  }
}

export function verifyPortableGrokHy4AntCertificate(
  certificate: PortableGrokHy4AntCertificate,
  signingSecret: string,
  verifyM214?: (cert: RecursiveSelfGlobalCertificate) => boolean
): PortableGrokHy4AntVerificationResult {
  const errors: string[] = [];
  const p = certificate.payload;

  const payloadDigestMatch = timingSafeHexEqual(digestOf(p), certificate.payloadDigest);
  if (!payloadDigestMatch) errors.push("payloadDigest mismatch (certificate payload tampered).");

  const signatureMatch = timingSafeHexEqual(
    hmacSha256Hex(signingSecret.trim(), certificate.payloadDigest),
    certificate.signature
  );
  if (!signatureMatch) errors.push("HMAC-SHA256 signature mismatch.");

  const prof = p.portableModelProfile;
  const expectedProfile = buildPortableModelProfile();
  const portableModelRefMatch =
    timingSafeHexEqual(digestOf(portableModelProfileSealFields(prof)), prof.portableModelRefDigest) &&
    timingSafeHexEqual(prof.portableModelRefDigest, expectedProfile.portableModelRefDigest) &&
    prof.defaultNamer === "grok_bot" &&
    prof.providerVendorLockIn === false &&
    prof.zeroExternalSecretRequiredForManifest === true &&
    prof.verificationGateDependsOnNamer === false &&
    isPortableModelNamer(p.portableModelSelection.selectedNamer) &&
    p.endogenousAntGraph.portableModelRefDigest === prof.portableModelRefDigest;
  if (!portableModelRefMatch) errors.push("Portable Grok/Hy4 model reference mismatch (model ref tampered).");

  const a = p.recursiveSelfAnchor;
  const m214 = a.m214Certificate;
  const m214PayloadOk = timingSafeHexEqual(digestOf(m214.payload), m214.payloadDigest);
  const m214SigOk = timingSafeHexEqual(hmacSha256Hex(signingSecret.trim(), m214.payloadDigest), m214.signature);
  const m214DeepOk = verifyM214 ? verifyM214(m214) : true;
  const recursiveSelfAnchorMatch =
    m214PayloadOk &&
    m214SigOk &&
    m214DeepOk &&
    a.m214CertificateDigest === m214.payloadDigest &&
    a.m214CertificateValid === true &&
    a.archiveRootDigest === m214.payload.archiveRootDigest &&
    a.datasetRepo === HF_DATASET_REPO &&
    a.archiveReadOnly === true &&
    a.triPillarDigest === m214.payload.triPillarBinding.triPillarDigest &&
    a.finalRecursiveSelfDigest === m214.payload.chainSummary.finalRecursiveSelfDigest &&
    a.memoryPillarDigest === m214.payload.memoryPillar.memoryPillarDigest &&
    a.modelPillarDigest === m214.payload.modelPillar.modelPillarDigest &&
    a.marketplacePillarDigest === m214.payload.marketplacePillar.marketplacePillarDigest &&
    timingSafeHexEqual(recursiveSelfRootDigestOf(m214), a.recursiveSelfRootDigest) &&
    p.endogenousAntGraph.recursiveSelfRootDigest === a.recursiveSelfRootDigest &&
    p.endogenousAntGraph.archiveRootDigest === a.archiveRootDigest &&
    a.substrate === "CPU_LIVE" &&
    a.allBitExactParity === true &&
    a.allTrialsFullCostVerified === true &&
    a.totalTrialsPassingParity === a.totalPairedTrials;
  if (!recursiveSelfAnchorMatch) errors.push("Recursive self() anchor mismatch (M214 / HF archive binding invalid).");

  const g = p.endogenousAntGraph;
  const actorIds = new Set(g.actors.map((x) => x.actorId));
  const requiredActors: readonly AntActorId[] = [
    "CONTROL_A",
    "ACTOR_NETWORK_N",
    "WORKBENCH_B",
    "MEMORY_ARCHIVE_M",
    "MARKETPLACE_REGISTRY_K",
  ];
  const ne = g.networkEffect;
  const verifiedCount = g.edges.filter((e) => e.verified).length;
  const antGraphMatch =
    g.schema === ENDOGENOUS_ANT_GRAPH_SCHEMA &&
    timingSafeHexEqual(digestOf(antGraphSealFields(g)), g.antGraphDigest) &&
    requiredActors.every((id) => actorIds.has(id)) &&
    g.actors.length === requiredActors.length &&
    g.edges.every((e) => actorIds.has(e.from) && actorIds.has(e.to)) &&
    ne.actorCount === g.actors.length &&
    ne.verifiedEdgeCount === verifiedCount &&
    ne.missingEdgeProposals === g.missingEdgeProposals.length &&
    ne.candidateEdgeCount === g.edges.length + g.missingEdgeProposals.length &&
    Math.abs(ne.networkDensity - round6(verifiedCount / (g.actors.length * (g.actors.length - 1)))) < 1e-9;
  if (!antGraphMatch) errors.push("Endogenous ANT graph mismatch (graph digest or structure tampered).");

  const gateNonOverrideValid =
    ne.gateNonOverrideInvariant === true &&
    ne.gateNonOverrideStatement === ANT_GATE_NON_OVERRIDE_INVARIANT &&
    ne.scopeTag === ANT_SCOPE_TAG &&
    g.missingEdgeProposals.every((m) => m.overridesGate === false && m.status === "PROPOSED_NOT_VERIFIED") &&
    a.netRegretProtectedAcrossCycles === true;
  if (!gateNonOverrideValid) errors.push("ANT gate-non-override invariant violated.");

  const l = p.lineage;
  const lineageMatch =
    l.runSeq >= 1 &&
    l.priorRunCount === l.runSeq - 1 &&
    l.priorRunCertificateDigests.length === l.priorRunCount &&
    (l.runSeq === 1
      ? l.prevRunCertificateDigest === ANT_LINEAGE_GENESIS_DIGEST &&
        l.prevLineageDigest === ANT_LINEAGE_GENESIS_DIGEST
      : l.prevRunCertificateDigest === l.priorRunCertificateDigests[l.priorRunCertificateDigests.length - 1]) &&
    l.lineageContinuous === true &&
    l.m202EpochAfter > l.m202EpochBefore &&
    timingSafeHexEqual(
      lineageDigestOf({
        runSeq: l.runSeq,
        prevLineageDigest: l.prevLineageDigest,
        prevRunCertificateDigest: l.prevRunCertificateDigest,
        recursiveSelfRootDigest: a.recursiveSelfRootDigest,
        antGraphDigest: g.antGraphDigest,
        portableModelRefDigest: prof.portableModelRefDigest,
        archiveRootDigest: a.archiveRootDigest,
      }),
      l.lineageDigest
    );
  if (!lineageMatch) errors.push("ANT / recursive-self lineage mismatch.");

  let annexIsolationValid = true;
  if (p.virtualSiliconAnnex !== null) {
    const x = p.virtualSiliconAnnex;
    annexIsolationValid =
      x.substrate === "SIMULATION_ONLY" &&
      x.evidenceOnly === true &&
      x.claimScope === "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM" &&
      x.mixedIntoCpuLiveMetrics === false &&
      x.benchmarkClass === "NOT_A_PHYSICAL_CHIP_BENCHMARK" &&
      x.hardwareReadiness === "NOT_ESTABLISHED" &&
      x.physicalBoardStatus === "needs real board" &&
      x.sourceAnnex.substrate === "SIMULATION_ONLY" &&
      x.sourceAnnex.mixedIntoCpuLiveMetrics === false &&
      timingSafeHexEqual(digestOf(x.sourceAnnex), x.annexDigest);
  }
  if (p.virtualSiliconAnnex !== m214.payload.virtualSiliconAnnex) {
    // structural equality via canonical digest
    annexIsolationValid =
      annexIsolationValid &&
      digestOf(p.virtualSiliconAnnex) === digestOf(m214.payload.virtualSiliconAnnex);
  }
  if (!annexIsolationValid) errors.push("Virtual Silicon annex isolation violated.");

  const s = p.commercialSafety;
  const truthBoundariesValid =
    p.schema === PORTABLE_GROK_HY4_ANT_CERTIFICATE_SCHEMA &&
    p.contract === PORTABLE_GROK_HY4_ANT_CONTRACT &&
    p.verticalId === FRONT_DOOR_VERTICAL &&
    p.tenantId === m214.payload.tenantId &&
    s.billingMutationExecuted === false &&
    s.stripeWritesExecuted === false &&
    s.outboundExecuted === false &&
    s.humanApprovalExecuted === false &&
    s.huggingFaceWritesExecuted === false &&
    s.acquisitionGate === ACQUISITION_GATE_LOCKED_LABEL &&
    p.honestBoundaries.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
    p.honestBoundaries.virtualSilicon === "SIMULATION_ONLY" &&
    p.honestBoundaries.physicalBoard === "needs real board" &&
    m214.payload.commercialSafety.huggingFaceWritesExecuted === false;
  if (!truthBoundariesValid) errors.push("Truth or commercial safety boundary violated.");

  void omitField;
  return deepFreeze({
    valid: errors.length === 0,
    payloadDigestMatch,
    signatureMatch,
    portableModelRefMatch,
    recursiveSelfAnchorMatch,
    antGraphMatch,
    lineageMatch,
    gateNonOverrideValid,
    annexIsolationValid,
    truthBoundariesValid,
    errors,
  });
}

export function renderPortableGrokHy4AntMarkdown(certificate: PortableGrokHy4AntCertificate): string {
  const p = certificate.payload;
  const g = p.endogenousAntGraph;
  const ne = g.networkEffect;
  const a = p.recursiveSelfAnchor;
  const lines: string[] = [
    "# M218 Portable Grok/Hy4 Topological Recursive self() & Endogenous ANT",
    "",
    "- **Contract:** `" + p.contract + "` | **Certificate:** `" + p.certificateId + "`",
    "- **Tenant:** `" + p.tenantId + "` | **Vertical:** `" + p.verticalId + "` | **Instance:** `" + p.instanceId + "`",
    "- **Portable model ref:** `" + p.portableModelProfile.portableModelRefDigest + "` (default `" + p.portableModelProfile.defaultNamer + "`, selected `" + p.portableModelSelection.selectedNamer + "`)",
    "- **Recursive self() root:** `" + a.recursiveSelfRootDigest + "` (M214 `" + a.m214CertificateDigest.slice(0, 12) + "`, archive `" + a.archiveRootDigest.slice(0, 12) + "`)",
    "- **CPU_LIVE parity:** " + String(a.totalTrialsPassingParity) + "/" + String(a.totalPairedTrials) + " | **int-sort net improvement:** " + String(a.intSortFinalMedianNetImprovementRatio) + "x",
    "",
    "## Endogenous Actor Network",
    "",
    "- **Actors:** " + String(ne.actorCount) + " | **Verified edges:** " + String(ne.verifiedEdgeCount) + " | **Missing-edge proposals:** " + String(ne.missingEdgeProposals),
    "- **Network density:** " + String(ne.networkDensity) + " | **Coordination gain ratio (CPU_LIVE):** " + String(ne.coordinationGainRatio),
    "- **Gate invariant:** " + ne.gateNonOverrideStatement,
    "- **Scope:** `" + ne.scopeTag + "`",
    "- **ANT graph digest:** `" + g.antGraphDigest + "`",
    "",
    "## Lineage",
    "",
    "- **Run seq:** " + String(p.lineage.runSeq) + " | **Lineage digest:** `" + p.lineage.lineageDigest + "` | **M202 epoch:** " + String(p.lineage.m202EpochBefore) + " -> " + String(p.lineage.m202EpochAfter),
    "",
  ];
  if (p.virtualSiliconAnnex !== null) {
    lines.push(
      "## Optional Virtual Silicon Annex (`SIMULATION_ONLY`, `evidenceOnly: true`)",
      "",
      "- **Benchmark Class:** `" + p.virtualSiliconAnnex.benchmarkClass + "` | **Physical Board:** `" + p.virtualSiliconAnnex.physicalBoardStatus + "`",
      ""
    );
  }
  lines.push("## Honest Boundaries", "", "- " + p.boundaryStrip);
  return lines.join("\n");
}
