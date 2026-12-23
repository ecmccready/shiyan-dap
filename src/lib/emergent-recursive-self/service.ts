/**
 * M225 - Emergent Recursive self() Sum-of-the-Whole Composer Service
 * Contract: aethel.emergent-recursive-self/1
 *
 * Stages:
 *   1. COMPUTE_SILICON vertical admission, portable namer and cycle validation
 *   2. M202 SQL ledger integrity check (409 LEDGER_TAMPER_DETECTED) and prior M225
 *      lineage hydration across cold restarts; replay guard (409 LINEAGE_REPLAY_DETECTED)
 *   3. Live M218 portable Grok/Hy4 ANT run (Model + Endogenous ANT pillars; composes
 *      the M214 CPU_LIVE recursive self() proof anchored to the M213 archive root)
 *   4. Live M215 Workbench commercial utilization run (Workbench pillar; composes
 *      M211 zero-leakage experience reuse, M212 Design Network provenance and M213)
 *   5. Live M219 orchestra run as an isolated vertical Evidence Pack reference
 *   6. Bind the 5 pillars, cross-verify pillar links, compute wholeCoherenceSummary
 *      and deterministic emergentWholeDigest
 *   7. Seal HMAC-SHA256 EmergentRecursiveSelfCertificate and persist M225 lineage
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
import {
  WorkbenchCommercialUtilizationError,
  WorkbenchCommercialUtilizationService,
} from "../workbench-commercial-utilization";
import {
  CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST,
  ClinicalOrchestraError,
  ClinicalOrchestraService,
  verifyClinicalOrchestraCertificate,
} from "../clinical-orchestra";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ANT_GATE_NON_OVERRIDE_INVARIANT,
  ANT_SCOPE_TAG,
  BOUNDARY_STRIP,
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_VERTICAL,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_PORTABLE_NAMER,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT as LEDGER_CONTRACT,
  EMERGENT_HONESTY_SCOPE,
  EMERGENT_LINEAGE_GENESIS_DIGEST,
  EMERGENT_PILLAR_ORDER,
  EMERGENT_PILLAR_SET_SCHEMA,
  EMERGENT_RECURSIVE_SELF_CERTIFICATE_SCHEMA,
  EMERGENT_RECURSIVE_SELF_CONTRACT,
  ENDOGENOUS_ANT_ACTOR_IDS,
  FRONT_DOOR_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  LINEAGE_REPLAY_DETECTED,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  PILLAR_DRIFT_DETECTED,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  PORTABLE_MODEL_FAMILY,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
  buildPortableModelProfile,
  canonicalJson,
  coherenceDigestOf,
  deepFreeze,
  digestOf,
  emergentLineageDigestOf,
  emergentWholeDigestOf,
  hmacSha256Hex,
  isPortableModelNamer,
  pillarDigestOf,
  pillarSetDigestOf,
  timingSafeHexEqual,
  type CrossPillarLink,
  type EmergentLineage,
  type EmergentPillarId,
  type EmergentPillarSet,
  type EmergentRecursiveSelfCertificate,
  type EmergentRecursiveSelfCertificatePayload,
  type EmergentRecursiveSelfVerificationResult,
  type EmergentVirtualSiliconAnnex,
  type EndogenousAntPillarBinding,
  type MarketplacePillarBinding,
  type MemoryPillarBinding,
  type ModelPillarBinding,
  type PortableModelNamer,
  type WholeCoherenceSummary,
  type WorkbenchPillarBinding,
} from "./contract";

export type EmergentRecursiveSelfErrorCode =
  | "VERTICAL_SEPARATION_VIOLATION"
  | "INVALID_REQUEST"
  | "INVALID_NAMER"
  | "INVALID_CYCLE_COUNT"
  | "SIGNING_SECRET_REQUIRED"
  | "UPSTREAM_STAGE_FAILED"
  | typeof PILLAR_DRIFT_DETECTED
  | typeof LINEAGE_REPLAY_DETECTED;

export class EmergentRecursiveSelfError extends Error {
  readonly code: EmergentRecursiveSelfErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(code: EmergentRecursiveSelfErrorCode, message: string, httpStatus = 400, detail: Record<string, unknown> = {}) {
    super(message);
    this.name = "EmergentRecursiveSelfError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunEmergentRecursiveSelfInput {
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

export interface RunEmergentRecursiveSelfOutput {
  readonly certificate: EmergentRecursiveSelfCertificate;
  readonly markdown: string;
}

export const EMERGENT_RECURSIVE_SELF_MARKER = "M225_EMERGENT_RECURSIVE_SELF:" as const;

interface PersistedLineageEntry {
  readonly runSeq: number;
  readonly certificateDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly emergentLineageDigest: string;
  readonly prevLineageDigest: string;
  readonly emergentWholeDigest: string;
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
    if (!rationale.startsWith(EMERGENT_RECURSIVE_SELF_MARKER)) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rationale.slice(EMERGENT_RECURSIVE_SELF_MARKER.length));
    } catch {
      continue;
    }
    if (typeof parsed !== "object" || parsed === null) continue;
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.runSeq === "number" &&
      typeof obj.certificateDigest === "string" &&
      typeof obj.prevRunCertificateDigest === "string" &&
      typeof obj.emergentLineageDigest === "string" &&
      typeof obj.prevLineageDigest === "string" &&
      typeof obj.emergentWholeDigest === "string" &&
      typeof obj.instanceId === "string"
    ) {
      entries.push({
        runSeq: obj.runSeq,
        certificateDigest: obj.certificateDigest,
        prevRunCertificateDigest: obj.prevRunCertificateDigest,
        emergentLineageDigest: obj.emergentLineageDigest,
        prevLineageDigest: obj.prevLineageDigest,
        emergentWholeDigest: obj.emergentWholeDigest,
        instanceId: obj.instanceId,
      });
    }
  }
  return entries.sort((a, b) => a.runSeq - b.runSeq);
}

function mapUpstreamError(stage: "M218" | "M215" | "M219", err: unknown): unknown {
  if (
    err instanceof PortableGrokHy4AntError ||
    err instanceof WorkbenchCommercialUtilizationError ||
    err instanceof ClinicalOrchestraError
  ) {
    if (err.code === "INVALID_NAMER") {
      return new EmergentRecursiveSelfError("INVALID_NAMER", stage + " stage: " + err.message, 400, {
        stage,
        upstreamCode: err.code,
      });
    }
    const code: EmergentRecursiveSelfErrorCode =
      err.code === "SIGNING_SECRET_REQUIRED" ? "SIGNING_SECRET_REQUIRED" : "UPSTREAM_STAGE_FAILED";
    return new EmergentRecursiveSelfError(code, stage + " pillar stage: " + err.message, err.httpStatus, {
      stage,
      upstreamCode: err.code,
    });
  }
  return err;
}

function withPillarDigest<T extends object>(fields: T): T & { readonly pillarDigest: string } {
  return { ...fields, pillarDigest: digestOf(fields) };
}

export function buildVirtualSiliconAnnex(): EmergentVirtualSiliconAnnex {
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

function annexIsolated(a: EmergentVirtualSiliconAnnex | null): boolean {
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

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

/** Cross-pillar links recomputed purely from the pillar bindings. */
export function computeCrossPillarLinks(s: Omit<EmergentPillarSet, "pillarSetDigest">): CrossPillarLink[] {
  const root = CANONICAL_ARCHIVE_ROOT_DIGEST;
  const ref = CANONICAL_PORTABLE_MODEL_REF_DIGEST;
  return [
    {
      linkId: "MEMORY_MODEL_ARCHIVE_ROOT",
      from: "MEMORY",
      to: "MODEL",
      basis: "M213 archive root digest shared by Memory and Model pillars",
      verified: s.memory.archiveRootDigest === root && s.model.archiveRootDigest === root,
    },
    {
      linkId: "MEMORY_MODEL_RECURSIVE_SELF_ROOT",
      from: "MEMORY",
      to: "MODEL",
      basis:
        "Memory (M215-bound) and Model (M218-bound) each carry a sealed M214 recursive self() root anchored to the same canonical M213 archive root",
      verified:
        /^[0-9a-f]{64}$/.test(s.memory.recursiveSelfRootDigest) &&
        /^[0-9a-f]{64}$/.test(s.model.recursiveSelfRootDigest) &&
        s.memory.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
        s.model.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST,
    },
    {
      linkId: "MODEL_MARKETPLACE_PORTABLE_REF",
      from: "MODEL",
      to: "MARKETPLACE",
      basis: "Portable Grok/Hy4 model reference digest shared by Model and isolated M219 Evidence Pack",
      verified: s.model.portableModelRefDigest === ref && s.marketplace.m219PortableModelRefDigest === ref,
    },
    {
      linkId: "MEMORY_MARKETPLACE_ARCHIVE_ROOT",
      from: "MEMORY",
      to: "MARKETPLACE",
      basis: "M213 archive root digest anchored by the isolated M219 Evidence Pack",
      verified: s.memory.archiveRootDigest === root && s.marketplace.m219ArchiveRootDigest === root,
    },
    {
      linkId: "MEMORY_WORKBENCH_ARCHIVE_ROOT",
      from: "MEMORY",
      to: "WORKBENCH",
      basis: "M213 archive root digest bound by M215 Workbench utilization",
      verified: s.memory.archiveRootDigest === root && s.workbench.archiveRootDigest === root,
    },
    {
      linkId: "WORKBENCH_MARKETPLACE_DESIGN_PROVENANCE",
      from: "WORKBENCH",
      to: "MARKETPLACE",
      basis: "M212 Compute/Silicon Design Network provenance verified inside M215 and referenced by Marketplace",
      verified: s.marketplace.m212RecordVerified && s.marketplace.provenanceUnbroken && s.marketplace.designLineageValid,
    },
    {
      linkId: "MODEL_ANT_PORTABLE_REF",
      from: "MODEL",
      to: "ENDOGENOUS_ANT",
      basis: "Portable Grok/Hy4 model reference digest bound into the endogenous ANT graph",
      verified: s.endogenousAnt.portableModelRefDigest === ref && s.model.portableModelRefDigest === ref,
    },
    {
      linkId: "ANT_MEMORY_ARCHIVE_ROOT",
      from: "ENDOGENOUS_ANT",
      to: "MEMORY",
      basis: "M213 archive root digest bound into the endogenous ANT graph (Memory Archive M)",
      verified: s.endogenousAnt.archiveRootDigest === root && s.memory.archiveRootDigest === root,
    },
    {
      linkId: "ANT_MODEL_RECURSIVE_SELF_ROOT",
      from: "ENDOGENOUS_ANT",
      to: "MODEL",
      basis: "M214 recursive self() root digest bound into the endogenous ANT graph",
      verified: s.endogenousAnt.recursiveSelfRootDigest === s.model.recursiveSelfRootDigest,
    },
    {
      linkId: "ANT_WORKBENCH_GATE_NON_OVERRIDE",
      from: "ENDOGENOUS_ANT",
      to: "WORKBENCH",
      basis: "ANT informs Control A and never overrides M172 bit-exact parity enforced by Workbench B",
      verified:
        s.endogenousAnt.gateNonOverrideInvariant === true &&
        s.workbench.allBitExactParity === true &&
        s.model.allBitExactParity === true,
    },
  ];
}

export function computeWholeCoherence(s: Omit<EmergentPillarSet, "pillarSetDigest">): WholeCoherenceSummary {
  const flags: Record<EmergentPillarId, boolean> = {
    MEMORY: s.memory.verified,
    MODEL: s.model.verified,
    MARKETPLACE: s.marketplace.verified,
    WORKBENCH: s.workbench.verified,
    ENDOGENOUS_ANT: s.endogenousAnt.verified,
  };
  const verifiedPillarCount = EMERGENT_PILLAR_ORDER.filter((id) => flags[id]).length;
  const links = computeCrossPillarLinks(s);
  const verifiedCrossPillarLinkCount = links.filter((l) => l.verified).length;
  const crossPillarLinkRatio = links.length > 0 ? verifiedCrossPillarLinkCount / links.length : 0;
  const cpuLive = s.workbench.intSortMedianNetImprovementRatio;
  const antGain = s.endogenousAnt.coordinationGainRatio;
  const compounding = round6((verifiedPillarCount / 5) * crossPillarLinkRatio * Math.max(antGain, 0));
  const gate = s.endogenousAnt.gateNonOverrideInvariant === true;
  const fields = {
    honestyScope: EMERGENT_HONESTY_SCOPE,
    pillarCount: 5 as const,
    verifiedPillarCount,
    verifiedPillarCoverage: String(verifiedPillarCount) + "/5",
    crossPillarLinks: links,
    crossPillarLinkCount: links.length,
    verifiedCrossPillarLinkCount,
    crossPillarLinkRatio: round6(crossPillarLinkRatio),
    cpuLiveNetComputeImprovementRatio: s.model.verified ? s.model.intSortFinalMedianNetImprovementRatio : null,
    cpuLiveWorkbenchIntSortMedianNetImprovementRatio: cpuLive,
    cpuLiveNetComputeImprovementVerified:
      s.model.allBitExactParity &&
      s.workbench.allBitExactParity &&
      s.workbench.intSortMedianNetImprovementRatio !== null &&
      s.workbench.intSortMedianNetImprovementRatio > 1,
    isolatedSinglePillarBaseline: 1 as const,
    antCoordinationGainRatio: antGain,
    compoundingCoherenceRatio: compounding,
    wholeExceedsIsolatedPillars: verifiedPillarCount === 5 && verifiedCrossPillarLinkCount === links.length && compounding > 1,
    gateNonOverrideInvariant: gate,
  };
  return { ...fields, coherenceDigest: digestOf(fields) };
}

export class EmergentRecursiveSelfService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly defaultInstanceId: string;
  readonly m218Service: PortableGrokHy4AntService;
  readonly m215Service: WorkbenchCommercialUtilizationService;
  readonly m219Service: ClinicalOrchestraService;

  constructor(
    durableStore: DurableFeedbackDecisionStore,
    defaultInstanceId = "m225-emergent-recursive-self-instance",
    fetchImpl?: HfReadOnlyFetch
  ) {
    this.durableStore = durableStore;
    this.defaultInstanceId = defaultInstanceId;
    this.m218Service = new PortableGrokHy4AntService(durableStore, defaultInstanceId + ":m218", fetchImpl);
    this.m215Service = new WorkbenchCommercialUtilizationService(durableStore, defaultInstanceId + ":m215");
    this.m219Service = new ClinicalOrchestraService(durableStore, defaultInstanceId + ":m219");
  }

  async runEmergentRecursiveSelf(input: RunEmergentRecursiveSelfInput): Promise<RunEmergentRecursiveSelfOutput> {
    const tenantId = input.tenantId.trim();
    if (tenantId.length === 0) {
      throw new EmergentRecursiveSelfError("INVALID_REQUEST", "tenantId is required.", 400);
    }

    const declaredVertical = (input.verticalId ?? input.vertical ?? FRONT_DOOR_VERTICAL).trim();
    if (declaredVertical !== FRONT_DOOR_VERTICAL) {
      throw new EmergentRecursiveSelfError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M225 emergent recursive self() serves only COMPUTE_SILICON; received vertical '" + declaredVertical + "'.",
        400,
        { receivedVertical: declaredVertical, requiredVertical: FRONT_DOOR_VERTICAL }
      );
    }

    let selectedNamer: PortableModelNamer = DEFAULT_PORTABLE_NAMER;
    if (input.namer !== undefined) {
      if (!isPortableModelNamer(input.namer)) {
        throw new EmergentRecursiveSelfError(
          "INVALID_NAMER",
          "namer must be one of the portable model family grok_fast, hy4_deep, grok_bot.",
          400,
          { receivedNamer: input.namer, allowedNamers: [...PORTABLE_MODEL_FAMILY] }
        );
      }
      selectedNamer = input.namer;
    }

    if (input.cycles !== undefined) {
      const c = input.cycles;
      if (!Number.isInteger(c) || c < MIN_RECURSIVE_CYCLES || c > MAX_RECURSIVE_CYCLES) {
        throw new EmergentRecursiveSelfError(
          "INVALID_CYCLE_COUNT",
          "cycles must be an integer between " + String(MIN_RECURSIVE_CYCLES) + " and " + String(MAX_RECURSIVE_CYCLES) + ".",
          400,
          { receivedCycles: c }
        );
      }
    }

    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new EmergentRecursiveSelfError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to seal M225 emergent recursive self() certificates.",
        503
      );
    }

    const instanceId = (input.instanceId ?? this.defaultInstanceId).trim() || this.defaultInstanceId;

    // Stage 2: M202 integrity (409 on tamper) + prior M225 lineage.
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);
    const priorRuns = parsePersistedRuns(hydratedBefore.decisionRecords);
    const runSeq = priorRuns.length + 1;
    const lastPrior = priorRuns.length > 0 ? priorRuns[priorRuns.length - 1] : null;
    const prevRunCertificateDigest = lastPrior ? lastPrior.certificateDigest : EMERGENT_LINEAGE_GENESIS_DIGEST;
    const prevLineageDigest = lastPrior ? lastPrior.emergentLineageDigest : EMERGENT_LINEAGE_GENESIS_DIGEST;

    if (input.expectedRunSeq !== undefined && input.expectedRunSeq !== runSeq) {
      throw new EmergentRecursiveSelfError(
        LINEAGE_REPLAY_DETECTED,
        "expectedRunSeq " + String(input.expectedRunSeq) + " does not match the next lineage sequence " + String(runSeq) + " (replay or stale epoch).",
        409,
        { expectedRunSeq: input.expectedRunSeq, nextRunSeq: runSeq }
      );
    }
    if (input.expectedPrevLineageDigest !== undefined && input.expectedPrevLineageDigest !== prevLineageDigest) {
      throw new EmergentRecursiveSelfError(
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

    // Stage 5: live M219 isolated vertical Evidence Pack reference.
    let m219Result;
    try {
      m219Result = await this.m219Service.runClinicalOrchestra({
        tenantId,
        vertical: CLINICAL_ORCHESTRA_VERTICAL,
        instanceId: instanceId + ":m219",
        namer: selectedNamer,
        includeVirtualSiliconAnnex: false,
        signingSecret,
      });
    } catch (err: unknown) {
      throw mapUpstreamError("M219", err);
    }
    const m219 = m219Result.certificate;
    const m219Valid = verifyClinicalOrchestraCertificate(m219, signingSecret).valid;

    const priorInstances = new Set(priorRuns.map((r) => r.instanceId));
    const lineageContinuous =
      priorRuns.length === 0
        ? prevRunCertificateDigest === EMERGENT_LINEAGE_GENESIS_DIGEST && prevLineageDigest === EMERGENT_LINEAGE_GENESIS_DIGEST
        : priorRuns.every(
            (r, i) =>
              r.runSeq === i + 1 &&
              r.prevRunCertificateDigest === (i === 0 ? EMERGENT_LINEAGE_GENESIS_DIGEST : priorRuns[i - 1].certificateDigest) &&
              r.prevLineageDigest === (i === 0 ? EMERGENT_LINEAGE_GENESIS_DIGEST : priorRuns[i - 1].emergentLineageDigest)
          );

    const hydratedComposed = await this.durableStore.loadTenantState(tenantId);
    const runEpoch = hydratedComposed.currentEpoch + 1;

    // Stage 6: bind pillars.
    const hf = m215.payload.hfRootAnchor;
    const pool = m215.payload.experiencePoolBinding;
    const memoryFields = {
      pillarId: "MEMORY" as const,
      ledgerContract: LEDGER_CONTRACT,
      experienceReuseContract: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
      archiveContract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
      datasetRepo: HF_DATASET_REPO,
      hubProfileUrl: HF_HUB_PROFILE_URL,
      archiveRootDigest: hf.archiveRootDigest,
      canonicalArchiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      archiveReadOnly: true as const,
      huggingFaceWritesExecuted: false as const,
      m213CertificateDigest: hf.m213CertificateDigest,
      m213CertificateVerified: hf.m213CertificateVerified,
      m211CertificateDigest: pool.m211CertificateDigest,
      m211CertificateVerified: pool.m211CertificateVerified,
      m211ZeroTenantLeakagePassed: pool.zeroTenantLeakagePassed && rs.m211ZeroTenantLeakagePassed,
      m211PoolHeadDigest: pool.poolHeadDigest,
      m211TotalVerifiedSamples: pool.totalVerifiedSamples,
      m202EpochBefore: hydratedBefore.currentEpoch,
      m202EpochAfter: runEpoch,
      m202DecisionHeadDigestBefore: hydratedBefore.decisionHeadDigest,
      coldRestartLineageContinuous: lineageContinuous,
      recursiveSelfRootDigest: hf.recursiveSelfRootDigest,
    };
    const memory: MemoryPillarBinding = withPillarDigest({
      ...memoryFields,
      verified:
        memoryFields.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
        rs.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
        memoryFields.m213CertificateVerified &&
        memoryFields.m211CertificateVerified &&
        memoryFields.m211ZeroTenantLeakagePassed &&
        lineageContinuous &&
        m215.payload.tenantId === tenantId,
    });

    const modelFields = {
      pillarId: "MODEL" as const,
      contract: PORTABLE_GROK_HY4_ANT_CONTRACT,
      m218CertificateDigest: m218.payloadDigest,
      m218CertificateValid: m218Valid,
      portableModelRefDigest: m218.payload.portableModelProfile.portableModelRefDigest,
      canonicalPortableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      defaultNamer: DEFAULT_PORTABLE_NAMER,
      selectedNamer: m218.payload.portableModelSelection.selectedNamer,
      portableFamily: [...PORTABLE_MODEL_FAMILY],
      providerVendorLockIn: m218.payload.portableModelProfile.providerVendorLockIn,
      archiveRootDigest: rs.archiveRootDigest,
      recursiveSelfRootDigest: rs.recursiveSelfRootDigest,
      m214CertificateDigest: rs.m214CertificateDigest,
      m214CertificateValid: rs.m214CertificateValid,
      substrate: "CPU_LIVE" as const,
      totalPairedTrials: rs.totalPairedTrials,
      totalTrialsPassingParity: rs.totalTrialsPassingParity,
      allBitExactParity: rs.allBitExactParity,
      intSortFinalMedianNetImprovementRatio: rs.intSortFinalMedianNetImprovementRatio,
    };
    const model: ModelPillarBinding = withPillarDigest({
      ...modelFields,
      verified:
        m218Valid &&
        rs.m214CertificateValid &&
        modelFields.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
        modelFields.providerVendorLockIn === false &&
        modelFields.selectedNamer === selectedNamer &&
        rs.substrate === "CPU_LIVE" &&
        rs.allBitExactParity &&
        rs.totalPairedTrials > 0 &&
        rs.totalTrialsPassingParity === rs.totalPairedTrials &&
        m218.payload.tenantId === tenantId,
    });

    const dn = m215.payload.designNetworkProvenance;
    const pack = m219.payload.marketplaceEvidencePack;
    const marketplaceFields = {
      pillarId: "MARKETPLACE" as const,
      designNetworkContract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
      orchestraContract: CLINICAL_ORCHESTRA_CONTRACT,
      m212RecordDigest: dn.m212RecordDigest,
      m212RecordVerified: dn.m212RecordVerified,
      designDigest: dn.designDigest,
      parentDesignDigest: dn.parentDesignDigest,
      designLineageValid: dn.lineageValid,
      provenanceUnbroken: dn.provenanceUnbroken,
      foundryArenaSubstrate: "SIMULATION_ONLY" as const,
      foundryArenaMixedIntoCpuLiveMetrics: dn.foundryArenaMixedIntoCpuLiveMetrics,
      m219ReferenceMode: "ISOLATED_VERTICAL_CONTRACT_REFERENCE" as const,
      m219CertificateDigest: m219.payloadDigest,
      m219CertificateValid: m219Valid,
      m219IsolatedVertical: m219.payload.vertical,
      m219FrontPageCommercialVertical: m219.payload.frontPageCommercialVertical,
      m219EvidencePackDigest: pack.packDigest,
      m219EvidencePackMarketplaceReady: pack.marketplaceReady === true,
      m219NonMedicalAdvice: pack.safetyBoundary.nonMedicalAdvice === true,
      m219HumanClinicianSignOffRequired: pack.safetyBoundary.humanClinicianSignOffRequired === true,
      m219PortableModelRefDigest: pack.portableModelRefDigest,
      m219ArchiveRootDigest: pack.archiveRootDigest,
      isolatedVerticalMixedIntoComputeSilicon: false as const,
    };
    const marketplace: MarketplacePillarBinding = withPillarDigest({
      ...marketplaceFields,
      verified:
        dn.m212RecordVerified &&
        dn.lineageValid &&
        dn.provenanceUnbroken &&
        dn.foundryArenaSubstrate === "SIMULATION_ONLY" &&
        dn.foundryArenaMixedIntoCpuLiveMetrics === false &&
        m219Valid &&
        marketplaceFields.m219IsolatedVertical === CLINICAL_ORCHESTRA_VERTICAL &&
        marketplaceFields.m219FrontPageCommercialVertical === FRONT_PAGE_COMMERCIAL_VERTICAL &&
        marketplaceFields.m219EvidencePackMarketplaceReady &&
        marketplaceFields.m219NonMedicalAdvice &&
        marketplaceFields.m219HumanClinicianSignOffRequired &&
        pack.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
        pack.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
        CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST === CANONICAL_ARCHIVE_ROOT_DIGEST &&
        m219.payload.tenantId === tenantId,
    });

    const cpu = m215.payload.cpuLiveUtilization;
    const gate = m215.payload.acceptanceGate;
    const workbenchFields = {
      pillarId: "WORKBENCH" as const,
      contract: WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
      m215CertificateDigest: m215.payloadDigest,
      m215CertificateValid: m215Valid,
      substrate: "CPU_LIVE" as const,
      coreValueMetric: CORE_VALUE_METRIC,
      totalPairedTrials: cpu.totalPairedTrials,
      totalTrialsPassingParity: cpu.totalTrialsPassingParity,
      allBitExactParity: cpu.allBitExactParity,
      allTrialsFullCostVerified: cpu.allTrialsFullCostVerified,
      fullCostComponents: 6 as const,
      netRegretProtectionEnforced: cpu.netRegretProtectionEnforced,
      intSortMedianNetImprovementRatio: cpu.intSortMedianNetImprovementRatio,
      verifiedValueFamilies: [...cpu.verifiedValueFamilies],
      baselineRetainedFamilies: [...cpu.baselineRetainedFamilies],
      aggregateVerifiedUsefulOutcomesPerTotalComputeCost: cpu.aggregateVerifiedUsefulOutcomesPerTotalComputeCost,
      archiveRootDigest: hf.archiveRootDigest,
      acceptanceGatePassed: gate.passed,
      acceptanceGateVerdict: gate.verdict,
    };
    const workbench: WorkbenchPillarBinding = withPillarDigest({
      ...workbenchFields,
      verified:
        m215Valid &&
        cpu.substrate === "CPU_LIVE" &&
        cpu.allBitExactParity &&
        cpu.allTrialsFullCostVerified &&
        cpu.totalPairedTrials > 0 &&
        cpu.totalTrialsPassingParity === cpu.totalPairedTrials &&
        cpu.netRegretProtectionEnforced &&
        cpu.coreValueMetric === CORE_VALUE_METRIC,
    });

    const ne = graph.networkEffect;
    const actorIds = graph.actors.map((a) => a.actorId as string);
    const antFields = {
      pillarId: "ENDOGENOUS_ANT" as const,
      contract: PORTABLE_GROK_HY4_ANT_CONTRACT,
      antGraphDigest: graph.antGraphDigest,
      actorIds,
      actorCount: ne.actorCount,
      candidateEdgeCount: ne.candidateEdgeCount,
      verifiedEdgeCount: ne.verifiedEdgeCount,
      networkDensity: ne.networkDensity,
      coordinationGainRatio: ne.coordinationGainRatio,
      gateNonOverrideInvariant: ne.gateNonOverrideInvariant === true,
      gateNonOverrideStatement: ANT_GATE_NON_OVERRIDE_INVARIANT,
      scopeTag: ANT_SCOPE_TAG,
      portableModelRefDigest: graph.portableModelRefDigest,
      archiveRootDigest: graph.archiveRootDigest,
      recursiveSelfRootDigest: graph.recursiveSelfRootDigest,
    };
    const ant: EndogenousAntPillarBinding = withPillarDigest({
      ...antFields,
      verified:
        m218Valid &&
        ne.actorCount === 5 &&
        actorIds.length === ENDOGENOUS_ANT_ACTOR_IDS.length &&
        ENDOGENOUS_ANT_ACTOR_IDS.every((id) => actorIds.includes(id)) &&
        ne.gateNonOverrideInvariant === true &&
        ne.scopeTag === ANT_SCOPE_TAG &&
        graph.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
        graph.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST,
    });

    const draft: Omit<EmergentPillarSet, "pillarSetDigest"> = {
      schema: EMERGENT_PILLAR_SET_SCHEMA,
      order: EMERGENT_PILLAR_ORDER,
      memory,
      model,
      marketplace,
      workbench,
      endogenousAnt: ant,
    };
    const coherence = computeWholeCoherence(draft);
    const pillarSetDigest = pillarSetDigestOf(draft);
    const pillars: EmergentPillarSet = {
      schema: draft.schema,
      order: draft.order,
      memory,
      model,
      marketplace,
      workbench,
      endogenousAnt: ant,
      pillarSetDigest,
    };

    const emergentWholeDigest = emergentWholeDigestOf({
      pillarSetDigest,
      coherenceDigest: coherence.coherenceDigest,
      selectedNamer,
      archiveRootDigest: memory.archiveRootDigest,
      portableModelRefDigest: model.portableModelRefDigest,
      runSeq,
      prevLineageDigest,
      prevRunCertificateDigest,
      m202EpochBefore: hydratedBefore.currentEpoch,
      m202DecisionHeadDigestBefore: hydratedBefore.decisionHeadDigest,
    });
    const emergentLineageDigest = emergentLineageDigestOf({
      runSeq,
      emergentWholeDigest,
      prevLineageDigest,
      prevRunCertificateDigest,
    });

    const lineage: EmergentLineage = {
      runSeq,
      prevRunCertificateDigest,
      prevLineageDigest,
      emergentLineageDigest,
      priorRunCount: priorRuns.length,
      priorRunCertificateDigests: priorRuns.map((r) => r.certificateDigest),
      coldRestartHydrated: priorRuns.length > 0 && !priorInstances.has(instanceId),
      lineageContinuous,
      ledger: {
        ledgerContract: LEDGER_CONTRACT,
        m202EpochBefore: hydratedBefore.currentEpoch,
        m202EpochAfter: runEpoch,
        m202EpochAfterComposedPillars: hydratedComposed.currentEpoch,
        m202FeedbackHeadDigestBefore: hydratedBefore.feedbackHeadDigest,
        m202DecisionHeadDigestBefore: hydratedBefore.decisionHeadDigest,
        m202StorageVerticalId: FRONT_DOOR_VERTICAL,
      },
    };

    const issuedAt = new Date().toISOString();
    const payload: EmergentRecursiveSelfCertificatePayload = {
      schema: EMERGENT_RECURSIVE_SELF_CERTIFICATE_SCHEMA,
      contract: EMERGENT_RECURSIVE_SELF_CONTRACT,
      certificateId:
        "m225-" + tenantId + "-run" + String(runSeq) + "-" + digestOf({ tenantId, runSeq, emergentWholeDigest }).slice(0, 12),
      tenantId,
      verticalId: FRONT_DOOR_VERTICAL,
      frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
      instanceId,
      issuedAt,
      honestyScope: EMERGENT_HONESTY_SCOPE,
      pillars,
      wholeCoherenceSummary: coherence,
      emergentWholeDigest,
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
    const certificate: EmergentRecursiveSelfCertificate = deepFreeze({ payload, payloadDigest, signature });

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
        emergentLineageDigest,
        prevLineageDigest,
        emergentWholeDigest,
        instanceId,
      },
    });

    return { certificate, markdown: renderEmergentRecursiveSelfMarkdown(certificate) };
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
      rationale: EMERGENT_RECURSIVE_SELF_MARKER + canonicalJson(args.persisted),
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
    certificate: EmergentRecursiveSelfCertificate,
    signingSecret: string
  ): EmergentRecursiveSelfVerificationResult {
    return verifyEmergentRecursiveSelfCertificate(certificate, signingSecret);
  }
}

export function verifyEmergentRecursiveSelfCertificate(
  certificate: EmergentRecursiveSelfCertificate,
  signingSecret: string
): EmergentRecursiveSelfVerificationResult {
  const errors: string[] = [];
  const failureCodes: string[] = [];
  const p = certificate.payload;
  const secret = signingSecret.trim();

  const payloadDigestMatch = timingSafeHexEqual(digestOf(p), certificate.payloadDigest);
  if (!payloadDigestMatch) errors.push("payloadDigest mismatch (certificate payload tampered).");
  const signatureMatch = timingSafeHexEqual(hmacSha256Hex(secret, certificate.payloadDigest), certificate.signature);
  if (!signatureMatch) errors.push("HMAC-SHA256 signature mismatch.");

  const s = p.pillars;
  const pillarDigestsMatch =
    s.schema === EMERGENT_PILLAR_SET_SCHEMA &&
    pillarDigestOf(s.memory) === s.memory.pillarDigest &&
    pillarDigestOf(s.model) === s.model.pillarDigest &&
    pillarDigestOf(s.marketplace) === s.marketplace.pillarDigest &&
    pillarDigestOf(s.workbench) === s.workbench.pillarDigest &&
    pillarDigestOf(s.endogenousAnt) === s.endogenousAnt.pillarDigest &&
    s.memory.pillarId === "MEMORY" &&
    s.model.pillarId === "MODEL" &&
    s.marketplace.pillarId === "MARKETPLACE" &&
    s.workbench.pillarId === "WORKBENCH" &&
    s.endogenousAnt.pillarId === "ENDOGENOUS_ANT" &&
    s.order.length === EMERGENT_PILLAR_ORDER.length &&
    s.order.every((id, i) => id === EMERGENT_PILLAR_ORDER[i]);
  if (!pillarDigestsMatch) errors.push("Pillar digest mismatch (pillar binding tampered).");

  const pillarSetMatch = pillarSetDigestOf(s) === s.pillarSetDigest;
  if (!pillarSetMatch) errors.push("Pillar set digest mismatch.");

  const pillarDriftDetected =
    s.memory.archiveRootDigest !== CANONICAL_ARCHIVE_ROOT_DIGEST ||
    s.memory.canonicalArchiveRootDigest !== CANONICAL_ARCHIVE_ROOT_DIGEST ||
    s.model.archiveRootDigest !== CANONICAL_ARCHIVE_ROOT_DIGEST ||
    s.model.portableModelRefDigest !== CANONICAL_PORTABLE_MODEL_REF_DIGEST ||
    s.model.canonicalPortableModelRefDigest !== CANONICAL_PORTABLE_MODEL_REF_DIGEST ||
    s.marketplace.m219ArchiveRootDigest !== CANONICAL_ARCHIVE_ROOT_DIGEST ||
    s.marketplace.m219PortableModelRefDigest !== CANONICAL_PORTABLE_MODEL_REF_DIGEST ||
    s.workbench.archiveRootDigest !== CANONICAL_ARCHIVE_ROOT_DIGEST ||
    s.endogenousAnt.archiveRootDigest !== CANONICAL_ARCHIVE_ROOT_DIGEST ||
    s.endogenousAnt.portableModelRefDigest !== CANONICAL_PORTABLE_MODEL_REF_DIGEST;
  if (pillarDriftDetected) {
    failureCodes.push(PILLAR_DRIFT_DETECTED);
    errors.push("Pillar drift detected against canonical M213 / portable model reference roots.");
  }

  // Coherence is recomputed from pillars; the Model CPU_LIVE ratio is stored in the
  // summary itself and is bound by the coherence digest and the HMAC seal.
  const recomputedLinks = computeCrossPillarLinks(s);
  const stored = p.wholeCoherenceSummary;
  const verifiedPillarCount = [s.memory, s.model, s.marketplace, s.workbench, s.endogenousAnt].filter((x) => x.verified).length;
  const verifiedLinks = recomputedLinks.filter((l) => l.verified).length;
  const linkRatio = recomputedLinks.length > 0 ? verifiedLinks / recomputedLinks.length : 0;
  const compounding = round6((verifiedPillarCount / 5) * linkRatio * Math.max(s.endogenousAnt.coordinationGainRatio, 0));
  const coherenceMatch =
    timingSafeHexEqual(coherenceDigestOf(stored), stored.coherenceDigest) &&
    stored.honestyScope === EMERGENT_HONESTY_SCOPE &&
    stored.verifiedPillarCount === verifiedPillarCount &&
    stored.verifiedPillarCoverage === String(verifiedPillarCount) + "/5" &&
    stored.crossPillarLinkCount === recomputedLinks.length &&
    stored.verifiedCrossPillarLinkCount === verifiedLinks &&
    JSON.stringify(stored.crossPillarLinks) === JSON.stringify(recomputedLinks) &&
    stored.antCoordinationGainRatio === s.endogenousAnt.coordinationGainRatio &&
    stored.compoundingCoherenceRatio === compounding &&
    stored.gateNonOverrideInvariant === (s.endogenousAnt.gateNonOverrideInvariant === true) &&
    stored.cpuLiveWorkbenchIntSortMedianNetImprovementRatio === s.workbench.intSortMedianNetImprovementRatio;
  if (!coherenceMatch) errors.push("wholeCoherenceSummary mismatch (coherence tampered).");

  const lin = p.lineage;
  const expectedWhole = emergentWholeDigestOf({
    pillarSetDigest: s.pillarSetDigest,
    coherenceDigest: stored.coherenceDigest,
    selectedNamer: s.model.selectedNamer,
    archiveRootDigest: s.memory.archiveRootDigest,
    portableModelRefDigest: s.model.portableModelRefDigest,
    runSeq: lin.runSeq,
    prevLineageDigest: lin.prevLineageDigest,
    prevRunCertificateDigest: lin.prevRunCertificateDigest,
    m202EpochBefore: lin.ledger.m202EpochBefore,
    m202DecisionHeadDigestBefore: lin.ledger.m202DecisionHeadDigestBefore,
  });
  const emergentWholeDigestMatch = timingSafeHexEqual(expectedWhole, p.emergentWholeDigest);
  if (!emergentWholeDigestMatch) errors.push("emergentWholeDigest mismatch (sum-of-the-whole digest tampered).");

  const expectedLineage = emergentLineageDigestOf({
    runSeq: lin.runSeq,
    emergentWholeDigest: p.emergentWholeDigest,
    prevLineageDigest: lin.prevLineageDigest,
    prevRunCertificateDigest: lin.prevRunCertificateDigest,
  });
  const lineageMatch = timingSafeHexEqual(expectedLineage, lin.emergentLineageDigest);
  if (!lineageMatch) errors.push("emergentLineageDigest mismatch (lineage tampered).");

  const genesisOk =
    lin.runSeq !== 1 ||
    (lin.prevLineageDigest === EMERGENT_LINEAGE_GENESIS_DIGEST &&
      lin.prevRunCertificateDigest === EMERGENT_LINEAGE_GENESIS_DIGEST);
  const lineageReplayDetected =
    !genesisOk ||
    lin.runSeq !== lin.priorRunCount + 1 ||
    lin.priorRunCertificateDigests.length !== lin.priorRunCount ||
    (lin.priorRunCount > 0 && lin.prevRunCertificateDigest !== lin.priorRunCertificateDigests[lin.priorRunCount - 1]) ||
    lin.lineageContinuous !== true ||
    lin.ledger.m202EpochAfter <= lin.ledger.m202EpochBefore ||
    lin.ledger.m202EpochAfterComposedPillars < lin.ledger.m202EpochBefore ||
    s.memory.m202EpochBefore !== lin.ledger.m202EpochBefore ||
    s.memory.m202EpochAfter !== lin.ledger.m202EpochAfter;
  if (lineageReplayDetected) {
    failureCodes.push(LINEAGE_REPLAY_DETECTED);
    errors.push("Lineage replay or stale epoch detected.");
  }

  const verticalSeparationValid =
    p.verticalId === FRONT_DOOR_VERTICAL &&
    p.frontPageCommercialVertical === FRONT_PAGE_COMMERCIAL_VERTICAL &&
    s.marketplace.m219IsolatedVertical === CLINICAL_ORCHESTRA_VERTICAL &&
    s.marketplace.m219FrontPageCommercialVertical === FRONT_PAGE_COMMERCIAL_VERTICAL &&
    s.marketplace.m219ReferenceMode === "ISOLATED_VERTICAL_CONTRACT_REFERENCE" &&
    s.marketplace.isolatedVerticalMixedIntoComputeSilicon === false &&
    s.marketplace.m219NonMedicalAdvice === true &&
    s.marketplace.m219HumanClinicianSignOffRequired === true;
  if (!verticalSeparationValid) errors.push("Vertical separation invalid.");

  const annexIsolationValid = annexIsolated(p.virtualSiliconAnnex);
  if (!annexIsolationValid) errors.push("Virtual Silicon annex isolation invalid.");

  const truthBoundariesValid =
    p.schema === EMERGENT_RECURSIVE_SELF_CERTIFICATE_SCHEMA &&
    p.contract === EMERGENT_RECURSIVE_SELF_CONTRACT &&
    p.honestyScope === EMERGENT_HONESTY_SCOPE &&
    p.commercialSafety.billingMutationExecuted === false &&
    p.commercialSafety.outboundExecuted === false &&
    p.commercialSafety.huggingFaceWritesExecuted === false &&
    JSON.stringify(p.honestBoundaries) === JSON.stringify(HONEST_BOUNDARIES) &&
    p.boundaryStrip === BOUNDARY_STRIP;
  if (!truthBoundariesValid) errors.push("Truth boundaries invalid.");

  const valid =
    payloadDigestMatch &&
    signatureMatch &&
    pillarDigestsMatch &&
    pillarSetMatch &&
    !pillarDriftDetected &&
    coherenceMatch &&
    emergentWholeDigestMatch &&
    lineageMatch &&
    !lineageReplayDetected &&
    verticalSeparationValid &&
    annexIsolationValid &&
    truthBoundariesValid;

  return {
    valid,
    payloadDigestMatch,
    signatureMatch,
    pillarDigestsMatch,
    pillarSetMatch,
    pillarDriftDetected,
    coherenceMatch,
    emergentWholeDigestMatch,
    lineageMatch,
    lineageReplayDetected,
    verticalSeparationValid,
    annexIsolationValid,
    truthBoundariesValid,
    failureCodes,
    errors,
  };
}

export function renderEmergentRecursiveSelfMarkdown(certificate: EmergentRecursiveSelfCertificate): string {
  const p = certificate.payload;
  const s = p.pillars;
  const c = p.wholeCoherenceSummary;
  const lines: string[] = [
    "# M225 Emergent Recursive self() Sum-of-the-Whole",
    "",
    "- **Contract:** `" + p.contract + "` | **Certificate:** `" + p.certificateId + "`",
    "- **Tenant:** `" + p.tenantId + "` | **Vertical:** `" + p.verticalId + "` | **Front-page commercial vertical:** `" + p.frontPageCommercialVertical + "`",
    "- **Honesty scope:** `" + p.honestyScope + "`",
    "- **Memory pillar:** M213 root `" + s.memory.archiveRootDigest + "` | M211 zero-leakage=" + String(s.memory.m211ZeroTenantLeakagePassed) + " | verified=" + String(s.memory.verified),
    "- **Model pillar:** portable ref `" + s.model.portableModelRefDigest + "` | namer `" + s.model.selectedNamer + "` | verified=" + String(s.model.verified),
    "- **Marketplace pillar:** M212 design `" + s.marketplace.designDigest + "` | isolated M219 pack `" + s.marketplace.m219EvidencePackDigest + "` (`" + s.marketplace.m219IsolatedVertical + "`) | verified=" + String(s.marketplace.verified),
    "- **Workbench pillar:** M172 parity " + String(s.workbench.totalTrialsPassingParity) + "/" + String(s.workbench.totalPairedTrials) + " | int-sort " + String(s.workbench.intSortMedianNetImprovementRatio) + "x | verified=" + String(s.workbench.verified),
    "- **Endogenous ANT pillar:** actors " + String(s.endogenousAnt.actorCount) + " | verified edges " + String(s.endogenousAnt.verifiedEdgeCount) + " | gateNonOverrideInvariant=" + String(s.endogenousAnt.gateNonOverrideInvariant),
    "- **Whole coherence:** coverage " + c.verifiedPillarCoverage + " | links " + String(c.verifiedCrossPillarLinkCount) + "/" + String(c.crossPillarLinkCount) + " | compounding " + String(c.compoundingCoherenceRatio),
    "- **emergentWholeDigest:** `" + p.emergentWholeDigest + "`",
    "- **Lineage:** run " + String(p.lineage.runSeq) + " | M202 epoch " + String(p.lineage.ledger.m202EpochBefore) + " -> " + String(p.lineage.ledger.m202EpochAfter),
    "",
  ];
  if (p.virtualSiliconAnnex !== null) {
    lines.push("Optional Virtual Silicon annex: `SIMULATION_ONLY`, `evidenceOnly: true`, `" + p.virtualSiliconAnnex.physicalBoardStatus + "`", "");
  }
  lines.push("## Honest Boundaries", "", "- " + p.boundaryStrip);
  return lines.join("\n");
}
