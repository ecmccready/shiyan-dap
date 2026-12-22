/**
 * M190 - AcquisitionIntelligenceService & atomic persisted store
 * (aethel.acquisition-intelligence/1).
 *
 *   recordDiscovery            Agent A registers an opportunity with provenance (DISCOVERED -> QUEUED_FOR_VALIDATION)
 *   rankDiscoveryQueue         ranks the tenant's queued opportunities and families by learned priors
 *   validateInIsolatedWorkbench Agent B runs real deterministic CPU_LIVE workloads, bit-exact oracle check
 *   decideWorkspaceAction      Workspace A promotes / rejects and updates learned priors (verified CPU_LIVE only)
 *   recordHumanOutreachApproval explicit human sign-off bound to opportunityId + evidenceSha256
 *   requestExternalOutreach    fail-closed unless a valid signed approval matches; never performs outbound calls
 *   verifyIntegrity / exportEvidenceBundle
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  baselineStrategyId,
  candidateStrategyIds,
  executeMeasured,
  makeWorkload,
  verifyIndependently,
  warmJit,
} from "../autonomous-optimization-proof/cpu-live-runner";
import { DEFAULT_PROOF_FAMILIES } from "../autonomous-optimization-proof/proof";
import {
  ACQUISITION_AUDIT_GENESIS,
  ACQUISITION_AUDIT_SCHEMA,
  ACQUISITION_EVIDENCE_SCHEMA,
  ACQUISITION_GATE_STATUS,
  ACQUISITION_HONEST_SCOPE_LIMITS,
  ACQUISITION_INTELLIGENCE_CONTRACT,
  ACQUISITION_STORE_SCHEMA,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  DISCOVERY_PRIOR_SCHEMA,
  EXTERNAL_INTERACTION_POLICY,
  FEEDBACK_EVENT_SCHEMA,
  HUMAN_OUTREACH_APPROVAL_SCHEMA,
  OPPORTUNITY_RECORD_SCHEMA,
  OUTREACH_DECISION_SCHEMA,
  TRUTH_BOUNDARIES,
  VALIDATION_RESULT_SCHEMA,
  VALID_CPU_FAMILIES,
  WORKSPACE_DECISION_SCHEMA,
  AcquisitionError,
  computeProvenanceDigest,
  deepFreeze,
  emptyStatusCounts,
  hashOf,
  isCpuFamilyId,
  isFaultMode,
  isHypothesisKind,
  isOutreachScope,
  isSha256Hex,
  isSourceKind,
  outcomesPerSecond,
  round3,
  round6,
  sealAuditEntry,
  sealFeedbackEvent,
  sealOpportunity,
  sealOutreachDecision,
  sealPrior,
  sealStoreFile,
  sealValidationResult,
  sealWorkspaceDecision,
  signOutreachApproval,
  verifyAcquisitionAuditChain,
  verifyFeedbackEventSeal,
  verifyOpportunitySeal,
  verifyOutreachApprovalSeal,
  verifyOutreachDecisionSeal,
  verifyPriorSeal,
  verifyStoreFileSeal,
  verifyValidationResultSeal,
  verifyWorkspaceDecisionSeal,
  type AcquisitionAuditEntry,
  type AcquisitionAuditEventKind,
  type AcquisitionEvidenceBundle,
  type AcquisitionFeedbackEvent,
  type AcquisitionFeedbackEventPayload,
  type AcquisitionIdempotencyRecord,
  type AcquisitionStoreFile,
  type CpuFamilyId,
  type DeliveredOutcomeMeasurement,
  type DiscoveryPriorRecord,
  type DiscoveryPriorRecordPayload,
  type FamilyAcquisitionSummary,
  type FeedbackEventKind,
  type HumanOutreachApprovalRecord,
  type OpportunityHypothesis,
  type OpportunityRecord,
  type OpportunityRecordPayload,
  type OpportunityStatus,
  type OutreachDecision,
  type OutreachDecisionOutcome,
  type OutreachScope,
  type SourceProvenance,
  type StatusTransition,
  type StrategyMeasurementSummary,
  type SubstrateClaim,
  type ValidationFailureReason,
  type ValidationFaultMode,
  type ValidationResult,
  type ValidationResultPayload,
  type ValidationVerdict,
  type WorkspaceDecision,
  type WorkspaceDecisionOutcome,
} from "./contract";

export interface AcquisitionActor {
  readonly agentId: string;
  readonly tenantId: string;
  readonly role: string;
}

export interface RecordDiscoveryInput {
  readonly discovery: unknown;
  readonly idempotencyKey: string;
}

export interface RecordDiscoveryResult {
  readonly opportunity: OpportunityRecord;
  readonly replayed: boolean;
  readonly httpStatus: number;
}

export interface RankedOpportunity {
  readonly opportunity: OpportunityRecord;
  readonly queueRank: number;
  readonly familyPriorRank: number;
  readonly familyOutcomesPerSec: number;
}

export interface DiscoveryQueueRanking {
  readonly tenantId: string;
  readonly rankedOpportunities: readonly RankedOpportunity[];
  readonly familyPriors: readonly DiscoveryPriorRecord[];
  readonly rankingBasis: "LEARNED_VERIFIED_CPU_LIVE_OUTCOMES_PER_SEC" | "COLD_DECLARED_FAMILY_ORDER";
}

export interface ValidateInput {
  readonly opportunityId: string;
  readonly faultMode?: ValidationFaultMode;
  readonly repeats?: number;
  readonly idempotencyKey?: string;
}

export interface ValidateResult {
  readonly opportunity: OpportunityRecord;
  readonly validationResult: ValidationResult;
  readonly decision: WorkspaceDecision;
  readonly feedbackEvent: AcquisitionFeedbackEvent;
  readonly familyPriors: readonly DiscoveryPriorRecord[];
  readonly replayed: boolean;
}

export interface HumanOutreachApprovalInput {
  readonly opportunityId: string;
  readonly approvedBy: string;
  readonly reason: string;
  readonly evidenceSha256: string;
  readonly scope?: OutreachScope;
}

export interface OutreachRequestInput {
  readonly opportunityId: string;
  readonly approvalId?: string | null;
  readonly approval?: unknown;
  readonly scope?: OutreachScope;
}

export interface OutreachRequestResult {
  readonly opportunity: OpportunityRecord;
  readonly decision: OutreachDecision;
}

export interface IntegrityReport {
  readonly ok: true;
  readonly epoch: number;
  readonly storeSha256: string;
  readonly auditEntryCount: number;
  readonly auditHeadSha256: string;
  readonly opportunityCount: number;
}

interface MutableStore {
  epoch: number;
  opportunities: OpportunityRecord[];
  priors: DiscoveryPriorRecord[];
  feedbackEvents: AcquisitionFeedbackEvent[];
  approvals: HumanOutreachApprovalRecord[];
  outreachDecisions: OutreachDecision[];
  idempotency: AcquisitionIdempotencyRecord[];
  auditEntries: AcquisitionAuditEntry[];
  updatedAt: string;
}

export interface AcquisitionServiceOptions {
  readonly storePath: string;
  readonly signingSecret: string | null;
  readonly now?: () => number;
}

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{1,127}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function atomicWriteJson(filePath: string, payload: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = filePath + ".tmp." + String(process.pid) + "." + crypto.randomBytes(4).toString("hex");
  fs.writeFileSync(tmpPath, JSON.stringify(payload), "utf8");
  const fd = fs.openSync(tmpPath, "r+");
  try {
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, filePath);
}

function defaultSizeFor(familyId: CpuFamilyId): number {
  return DEFAULT_PROOF_FAMILIES.find((f) => f.familyId === familyId)?.size ?? 128;
}

let jitWarmed = false;
function ensureJitWarmed(): void {
  if (jitWarmed) return;
  warmJit(VALID_CPU_FAMILIES);
  jitWarmed = true;
}

interface AgentBRun {
  readonly verdict: ValidationVerdict;
  readonly failureReason: ValidationFailureReason | null;
  readonly failureDetail: string | null;
  readonly baselineStrategyId: string | null;
  readonly selectedStrategyId: string | null;
  readonly characterization: readonly StrategyMeasurementSummary[];
  readonly delivered: DeliveredOutcomeMeasurement | null;
  readonly characterizationCpuMs: number;
  readonly totalValidationCpuMs: number;
  readonly verifiedUsefulOutcomes: number;
  readonly outcomesPerSec: number;
  readonly workloadId: string;
  readonly inputSha256: string;
}

/**
 * Agent B isolated Workbench validation on real deterministic CPU_LIVE workloads.
 * Characterization measures every candidate M172 strategy; the fastest bit-exact strategy is
 * delivered again and independently verified. The measured outcome rate is
 * repeats / (delivered CPU ms + independent verifier CPU ms), i.e.
 * Verified useful outcomes / Total compute cost.
 */
function runAgentBValidation(
  familyId: CpuFamilyId,
  size: number,
  seed: number,
  label: string,
  repeats: number,
  faultMode: ValidationFaultMode,
  substrateClaim: SubstrateClaim
): AgentBRun {
  ensureJitWarmed();
  const workload = makeWorkload(familyId, size, seed, label);
  const base = {
    workloadId: workload.workloadId,
    inputSha256: workload.inputSha256,
  };
  if (substrateClaim === "SIMULATION_ONLY") {
    return {
      ...base,
      verdict: "EVIDENCE_ONLY_SIMULATION",
      failureReason: "SIMULATION_ONLY_EVIDENCE_ONLY",
      failureDetail: "SIMULATION_ONLY opportunities are evidenceOnly; no CPU_LIVE validation is credited and priors are unchanged.",
      baselineStrategyId: null,
      selectedStrategyId: null,
      characterization: [],
      delivered: null,
      characterizationCpuMs: 0,
      totalValidationCpuMs: 0,
      verifiedUsefulOutcomes: 0,
      outcomesPerSec: 0,
    };
  }
  const baseline = baselineStrategyId(familyId);
  const order = [baseline, ...candidateStrategyIds(familyId).filter((s) => s !== baseline)];
  const characterization: StrategyMeasurementSummary[] = [];
  let characterizationCpuMs = 0;
  let bestStrategy: string | null = null;
  let bestMedian = Number.POSITIVE_INFINITY;
  try {
    if (faultMode === "EXECUTION_FAULT") {
      throw new Error("injected execution fault in isolated validation Workbench");
    }
    for (const s of order) {
      const m = executeMeasured(workload, s, repeats);
      const v = verifyIndependently(workload, m.output);
      characterizationCpuMs += m.totalCpuMs + v.verifierCpuMs;
      characterization.push({
        strategyId: s,
        medianCpuMs: m.medianCpuMs,
        totalCpuMs: m.totalCpuMs,
        totalWallMs: m.totalWallMs,
        outputSha256: m.outputSha256,
        bitExact: v.verified,
      });
      if (v.verified && m.medianCpuMs < bestMedian) {
        bestMedian = m.medianCpuMs;
        bestStrategy = s;
      }
    }
  } catch (err) {
    return {
      ...base,
      verdict: "REJECTED",
      failureReason: "EXECUTION_FAULT",
      failureDetail: err instanceof Error ? err.message : String(err),
      baselineStrategyId: baseline,
      selectedStrategyId: null,
      characterization,
      delivered: null,
      characterizationCpuMs: round3(characterizationCpuMs),
      totalValidationCpuMs: round3(characterizationCpuMs),
      verifiedUsefulOutcomes: 0,
      outcomesPerSec: 0,
    };
  }
  if (!bestStrategy) {
    return {
      ...base,
      verdict: "REJECTED",
      failureReason: "NO_BIT_EXACT_STRATEGY",
      failureDetail: "No candidate strategy produced bit-exact output against the independent oracle.",
      baselineStrategyId: baseline,
      selectedStrategyId: null,
      characterization,
      delivered: null,
      characterizationCpuMs: round3(characterizationCpuMs),
      totalValidationCpuMs: round3(characterizationCpuMs),
      verifiedUsefulOutcomes: 0,
      outcomesPerSec: 0,
    };
  }
  const deliveredRun = executeMeasured(workload, bestStrategy, repeats);
  let output = deliveredRun.output;
  if (faultMode === "CORRUPTED_OUTPUT" && output.length > 0) {
    output = Int32Array.from(output);
    output[0] = (output[0] + 1) | 0;
  }
  const verdict = verifyIndependently(workload, output);
  const cost = deliveredRun.totalCpuMs + verdict.verifierCpuMs;
  const actualSha256 = faultMode === "CORRUPTED_OUTPUT" ? verdict.actualSha256 : deliveredRun.outputSha256;
  const delivered: DeliveredOutcomeMeasurement = {
    strategyId: bestStrategy,
    repeats,
    deliveredCpuMs: deliveredRun.totalCpuMs,
    deliveredWallMs: deliveredRun.totalWallMs,
    verifierCpuMs: verdict.verifierCpuMs,
    totalComputeCostCpuMs: round3(cost),
    expectedSha256: verdict.expectedSha256,
    actualSha256,
    bitExact: verdict.bitExact,
    digestMatch: verdict.digestMatch,
  };
  const ok = verdict.verified;
  return {
    ...base,
    verdict: ok ? "VERIFIED_BIT_EXACT" : "REJECTED",
    failureReason: ok ? null : "ORACLE_MISMATCH",
    failureDetail: ok
      ? null
      : "Delivered output failed bit-exact independent oracle verification (expected " +
        verdict.expectedSha256.slice(0, 12) +
        ", actual " +
        verdict.actualSha256.slice(0, 12) +
        ").",
    baselineStrategyId: baseline,
    selectedStrategyId: bestStrategy,
    characterization,
    delivered,
    characterizationCpuMs: round3(characterizationCpuMs),
    totalValidationCpuMs: round3(characterizationCpuMs + cost),
    verifiedUsefulOutcomes: ok ? repeats : 0,
    outcomesPerSec: ok ? outcomesPerSecond(repeats, cost) : 0,
  };
}

export class AcquisitionIntelligenceService {
  readonly storePath: string;
  private readonly signingSecret: string | null;
  private readonly now: () => number;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(options: AcquisitionServiceOptions) {
    this.storePath = options.storePath;
    this.signingSecret =
      options.signingSecret && options.signingSecret.trim().length >= 16 ? options.signingSecret : null;
    this.now = options.now ?? (() => Date.now());
  }

  isSigningConfigured(): boolean {
    return this.signingSecret !== null;
  }

  private secret(): string {
    if (!this.signingSecret) {
      throw new AcquisitionError(
        "SIGNING_NOT_CONFIGURED",
        "Acquisition intelligence signing secret is not configured; service is fail-closed."
      );
    }
    return this.signingSecret;
  }

  private iso(): string {
    return new Date(this.now()).toISOString();
  }

  private withLock<T>(fn: () => Promise<T> | T): Promise<T> {
    const run = this.queue.then(() => fn());
    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  // -------------------------------------------------------------------------
  // Persistence
  // -------------------------------------------------------------------------

  private emptyStore(): MutableStore {
    return {
      epoch: 0,
      opportunities: [],
      priors: [],
      feedbackEvents: [],
      approvals: [],
      outreachDecisions: [],
      idempotency: [],
      auditEntries: [],
      updatedAt: new Date(0).toISOString(),
    };
  }

  private storePayload(store: MutableStore) {
    const chain = verifyAcquisitionAuditChain(store.auditEntries);
    return {
      schema: ACQUISITION_STORE_SCHEMA,
      contract: ACQUISITION_INTELLIGENCE_CONTRACT,
      epoch: store.epoch,
      opportunities: store.opportunities,
      priors: store.priors,
      feedbackEvents: store.feedbackEvents,
      approvals: store.approvals,
      outreachDecisions: store.outreachDecisions,
      idempotency: store.idempotency,
      auditEntries: store.auditEntries,
      auditHeadSha256: chain.headSha256,
      acquisitionGate: ACQUISITION_GATE_STATUS,
      updatedAt: store.updatedAt,
    } as const;
  }

  private loadStore(): MutableStore {
    const secret = this.secret();
    if (!fs.existsSync(this.storePath)) return this.emptyStore();
    let parsed: unknown;
    try {
      parsed = JSON.parse(fs.readFileSync(this.storePath, "utf8"));
    } catch {
      throw new AcquisitionError("PERSISTENCE_COMMITTED_TAMPER", "Acquisition store is unreadable or corrupted.");
    }
    if (!isPlainObject(parsed) || parsed.schema !== ACQUISITION_STORE_SCHEMA) {
      throw new AcquisitionError("PERSISTENCE_COMMITTED_TAMPER", "Acquisition store schema mismatch.");
    }
    const file = parsed as unknown as AcquisitionStoreFile;
    if (!verifyStoreFileSeal(file)) {
      throw new AcquisitionError("PERSISTENCE_COMMITTED_TAMPER", "Acquisition store failed SHA-256 integrity verification.");
    }
    for (const o of file.opportunities) {
      if (!verifyOpportunitySeal(o) || computeProvenanceDigest(o.sourceProvenance) !== o.provenanceSha256) {
        throw new AcquisitionError("PERSISTENCE_COMMITTED_TAMPER", "Committed opportunity failed seal or provenance verification.", {
          opportunityId: o.opportunityId,
        });
      }
      if (o.validationResult && !verifyValidationResultSeal(secret, o.validationResult)) {
        throw new AcquisitionError("PERSISTENCE_COMMITTED_TAMPER", "Committed validation result failed signature verification.", {
          opportunityId: o.opportunityId,
        });
      }
      if (o.workspaceDecision && !verifyWorkspaceDecisionSeal(o.workspaceDecision)) {
        throw new AcquisitionError("PERSISTENCE_COMMITTED_TAMPER", "Committed Workspace A decision failed seal verification.", {
          opportunityId: o.opportunityId,
        });
      }
    }
    for (const p of file.priors) {
      if (!verifyPriorSeal(p)) {
        throw new AcquisitionError("PERSISTENCE_COMMITTED_TAMPER", "Committed discovery prior failed seal verification.", {
          familyId: p.familyId,
        });
      }
    }
    for (const e of file.feedbackEvents) {
      if (!verifyFeedbackEventSeal(e)) {
        throw new AcquisitionError("PERSISTENCE_COMMITTED_TAMPER", "Committed feedback event failed seal verification.", {
          eventId: e.eventId,
        });
      }
    }
    for (const a of file.approvals) {
      if (!verifyOutreachApprovalSeal(secret, a)) {
        throw new AcquisitionError("PERSISTENCE_COMMITTED_TAMPER", "Committed human outreach approval failed signature verification.", {
          approvalId: a.approvalId,
        });
      }
    }
    for (const d of file.outreachDecisions) {
      if (!verifyOutreachDecisionSeal(d)) {
        throw new AcquisitionError("PERSISTENCE_COMMITTED_TAMPER", "Committed outreach decision failed seal verification.", {
          outreachDecisionId: d.outreachDecisionId,
        });
      }
    }
    const chain = verifyAcquisitionAuditChain(file.auditEntries);
    if (!chain.ok || chain.headSha256 !== file.auditHeadSha256) {
      throw new AcquisitionError("PERSISTENCE_COMMITTED_TAMPER", "Acquisition audit chain failed verification: " + chain.reason);
    }
    if (file.acquisitionGate.gateState !== "LOCKED" || file.acquisitionGate.verifiedCustomerProofs !== 0) {
      throw new AcquisitionError("PERSISTENCE_COMMITTED_TAMPER", "Acquisition gate status was altered.");
    }
    return {
      epoch: file.epoch,
      opportunities: [...file.opportunities],
      priors: [...file.priors],
      feedbackEvents: [...file.feedbackEvents],
      approvals: [...file.approvals],
      outreachDecisions: [...file.outreachDecisions],
      idempotency: [...file.idempotency],
      auditEntries: [...file.auditEntries],
      updatedAt: file.updatedAt,
    };
  }

  private commitStore(store: MutableStore): string {
    store.epoch += 1;
    store.updatedAt = this.iso();
    const file = sealStoreFile(this.storePayload(store));
    atomicWriteJson(this.storePath, file);
    return file.storeSha256;
  }

  private appendAudit(
    store: MutableStore,
    entry: {
      readonly tenantId: string;
      readonly opportunityId: string;
      readonly eventKind: AcquisitionAuditEventKind;
      readonly fromStatus: OpportunityStatus | null;
      readonly toStatus: OpportunityStatus | null;
      readonly actorId: string;
      readonly reason: string;
      readonly subjectSha256: string | null;
      readonly costCpuMs: number;
    }
  ): AcquisitionAuditEntry {
    const prev =
      store.auditEntries.length > 0 ? store.auditEntries[store.auditEntries.length - 1].entrySha256 : ACQUISITION_AUDIT_GENESIS;
    const sealed = sealAuditEntry({
      schema: ACQUISITION_AUDIT_SCHEMA,
      seq: store.auditEntries.length,
      ...entry,
      recordedAt: this.iso(),
      prevSha256: prev,
    });
    store.auditEntries.push(sealed);
    return sealed;
  }

  private appendFeedback(
    store: MutableStore,
    payload: Omit<AcquisitionFeedbackEventPayload, "schema" | "eventId" | "recordedAt" | "rankingAfter">
  ): AcquisitionFeedbackEvent {
    const sealed = sealFeedbackEvent({
      schema: FEEDBACK_EVENT_SCHEMA,
      eventId: "fb-" + String(store.feedbackEvents.length + 1).padStart(6, "0"),
      ...payload,
      rankingAfter: this.rankPriors(store, payload.tenantId).map((p) => p.familyId),
      recordedAt: this.iso(),
    });
    store.feedbackEvents.push(sealed);
    return sealed;
  }

  private findOpportunity(store: MutableStore, tenantId: string, opportunityId: string): OpportunityRecord {
    const rec = store.opportunities.find((o) => o.tenantId === tenantId && o.opportunityId === opportunityId);
    if (!rec) {
      throw new AcquisitionError("OPPORTUNITY_NOT_FOUND", "Opportunity not found for this tenant.", { opportunityId, tenantId });
    }
    return rec;
  }

  private replaceOpportunity(store: MutableStore, next: OpportunityRecordPayload): OpportunityRecord {
    const sealed = sealOpportunity(next);
    const idx = store.opportunities.findIndex((o) => o.tenantId === next.tenantId && o.opportunityId === next.opportunityId);
    if (idx < 0) store.opportunities.push(sealed);
    else store.opportunities[idx] = sealed;
    return sealed;
  }

  private payloadOf(rec: OpportunityRecord): OpportunityRecordPayload {
    const { recordSha256, ...payload } = rec;
    void recordSha256;
    return payload;
  }

  private transition(
    history: readonly StatusTransition[],
    from: OpportunityStatus | null,
    to: OpportunityStatus,
    actorId: string,
    reason: string
  ): StatusTransition[] {
    return [...history, { from, to, at: this.iso(), actorId, reason }];
  }

  // -------------------------------------------------------------------------
  // Priors
  // -------------------------------------------------------------------------

  private priorOf(store: MutableStore, tenantId: string, familyId: CpuFamilyId): DiscoveryPriorRecordPayload {
    const existing = store.priors.find((p) => p.tenantId === tenantId && p.familyId === familyId);
    if (existing) {
      const { priorSha256, ...payload } = existing;
      void priorSha256;
      return payload;
    }
    return {
      schema: DISCOVERY_PRIOR_SCHEMA,
      tenantId,
      familyId,
      outcomesPerSec: 0,
      validationPassRate: 0,
      sampleCount: 0,
      verifiedOutcomeCount: 0,
      rejectedValidationCount: 0,
      lastUpdatedAt: new Date(0).toISOString(),
      priorRank: 0,
      updatedFrom: "VERIFIED_AGENT_B_CPU_LIVE_OUTCOMES_ONLY",
    };
  }

  private putPrior(store: MutableStore, payload: DiscoveryPriorRecordPayload): void {
    const idx = store.priors.findIndex((p) => p.tenantId === payload.tenantId && p.familyId === payload.familyId);
    const sealed = sealPrior(payload);
    if (idx < 0) store.priors.push(sealed);
    else store.priors[idx] = sealed;
  }

  /** Families ranked by learned verified CPU_LIVE outcomes/s; unmeasured families keep declared order after measured ones. */
  private rankPriors(store: MutableStore, tenantId: string): DiscoveryPriorRecord[] {
    const all = VALID_CPU_FAMILIES.map((f) => this.priorOf(store, tenantId, f));
    const declaredIndex = (f: CpuFamilyId) => VALID_CPU_FAMILIES.indexOf(f);
    all.sort((a, b) => {
      const am = a.sampleCount > 0;
      const bm = b.sampleCount > 0;
      if (am !== bm) return am ? -1 : 1;
      if (am && bm && b.outcomesPerSec !== a.outcomesPerSec) return b.outcomesPerSec - a.outcomesPerSec;
      return declaredIndex(a.familyId) - declaredIndex(b.familyId);
    });
    return all.map((p, i) => sealPrior({ ...p, priorRank: i + 1 }));
  }

  private refreshPriorRanks(store: MutableStore, tenantId: string): void {
    for (const p of this.rankPriors(store, tenantId)) {
      const idx = store.priors.findIndex((x) => x.tenantId === tenantId && x.familyId === p.familyId);
      if (idx >= 0) store.priors[idx] = p;
      else if (p.sampleCount > 0 || p.rejectedValidationCount > 0) store.priors.push(p);
    }
  }

  // -------------------------------------------------------------------------
  // Discovery (Agent A)
  // -------------------------------------------------------------------------

  private validateDiscoveryShape(
    raw: unknown,
    actor: AcquisitionActor
  ): {
    readonly opportunityId: string | null;
    readonly tenantId: string;
    readonly sourceProvenance: SourceProvenance;
    readonly targetFamily: CpuFamilyId;
    readonly size: number;
    readonly seed: number;
    readonly hypothesis: OpportunityHypothesis;
  } {
    if (!isPlainObject(raw)) throw new AcquisitionError("INVALID_DISCOVERY", "Discovery must be a JSON object.");
    const tenantId = str(raw.tenantId) || actor.tenantId;
    if (tenantId !== actor.tenantId) {
      throw new AcquisitionError("TENANT_MISMATCH", "Discovery tenantId does not match the authenticated tenant.", {
        tenantId,
      });
    }
    const prov = raw.sourceProvenance;
    if (!isPlainObject(prov)) throw new AcquisitionError("INVALID_DISCOVERY", "sourceProvenance is required.");
    const claim = prov.substrateClaim;
    if (claim !== "CPU_LIVE" && claim !== "SIMULATION_ONLY") {
      throw new AcquisitionError(
        "UNSUPPORTED_SUBSTRATE",
        "Unsupported substrate claim; only CPU_LIVE or SIMULATION_ONLY (evidenceOnly) are accepted.",
        { substrateClaim: typeof claim === "string" ? claim : null }
      );
    }
    if (!isSourceKind(prov.sourceKind)) {
      throw new AcquisitionError("INVALID_DISCOVERY", "sourceProvenance.sourceKind must be a declared internal source kind.");
    }
    const sourceRef = str(prov.sourceRef);
    const observedAt = str(prov.observedAt);
    if (!sourceRef || !observedAt || Number.isNaN(Date.parse(observedAt))) {
      throw new AcquisitionError("INVALID_DISCOVERY", "sourceProvenance requires sourceRef and an ISO observedAt.");
    }
    let evidenceSha256: string;
    if (typeof prov.evidence === "string" || isPlainObject(prov.evidence) || Array.isArray(prov.evidence)) {
      const computed = typeof prov.evidence === "string" ? hashOf({ evidence: prov.evidence }) : hashOf(prov.evidence);
      if (prov.evidenceSha256 !== undefined && prov.evidenceSha256 !== computed) {
        throw new AcquisitionError("PROVENANCE_DIGEST_MISMATCH", "evidenceSha256 does not match the supplied evidence.");
      }
      evidenceSha256 = computed;
    } else {
      if (!isSha256Hex(prov.evidenceSha256)) {
        throw new AcquisitionError("INVALID_DISCOVERY", "sourceProvenance.evidenceSha256 must be a lowercase SHA-256 hex digest.");
      }
      evidenceSha256 = prov.evidenceSha256;
    }
    if (!isCpuFamilyId(raw.targetFamily)) {
      throw new AcquisitionError("UNSUPPORTED_FAMILY", "targetFamily must be one of the five CPU_LIVE families.", {
        targetFamily: typeof raw.targetFamily === "string" ? raw.targetFamily : null,
      });
    }
    const targetFamily = raw.targetFamily;
    const size = raw.size === undefined ? defaultSizeFor(targetFamily) : Number(raw.size);
    const seed = raw.seed === undefined ? 1001 : Number(raw.seed);
    if (!Number.isInteger(size) || size < 2 || size > 20000 || !Number.isInteger(seed) || seed < 0) {
      throw new AcquisitionError("INVALID_DISCOVERY", "size must be an integer in [2, 20000] and seed a non-negative integer.");
    }
    const hyp = raw.hypothesis;
    if (!isPlainObject(hyp) || !isHypothesisKind(hyp.kind) || str(hyp.statement).length < 8) {
      throw new AcquisitionError("INVALID_DISCOVERY", "hypothesis requires a declared kind and a statement of at least 8 characters.");
    }
    const opportunityId = raw.opportunityId === undefined ? null : str(raw.opportunityId);
    if (opportunityId !== null && !ID_RE.test(opportunityId)) {
      throw new AcquisitionError("INVALID_DISCOVERY", "opportunityId has an invalid format.");
    }
    return {
      opportunityId,
      tenantId,
      sourceProvenance: { sourceKind: prov.sourceKind, sourceRef, observedAt, evidenceSha256, substrateClaim: claim },
      targetFamily,
      size,
      seed,
      hypothesis: {
        kind: hyp.kind,
        statement: str(hyp.statement),
        expectedValidation: "BIT_EXACT_INDEPENDENT_ORACLE",
        falsifiableBy: "ORACLE_MISMATCH_OR_EXECUTION_FAULT",
      },
    };
  }

  async recordDiscovery(actor: AcquisitionActor, input: RecordDiscoveryInput): Promise<RecordDiscoveryResult> {
    return this.withLock(() => {
      const store = this.loadStore();
      const idempotencyKey = str(input.idempotencyKey);
      if (!idempotencyKey) {
        throw new AcquisitionError("IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key is required to register a discovery.");
      }
      const requestSha256 = hashOf(input.discovery ?? null);
      const prior = store.idempotency.find(
        (i) => i.tenantId === actor.tenantId && i.operation === "DISCOVER" && i.idempotencyKey === idempotencyKey
      );
      if (prior) {
        if (prior.requestSha256 !== requestSha256) {
          throw new AcquisitionError("IDEMPOTENCY_CONFLICT", "Idempotency-Key was already used with a different discovery.");
        }
        return {
          opportunity: this.findOpportunity(store, actor.tenantId, prior.subjectId),
          replayed: true,
          httpStatus: prior.responseStatus,
        };
      }
      const d = this.validateDiscoveryShape(input.discovery, actor);
      const provenanceSha256 = computeProvenanceDigest(d.sourceProvenance);
      const opportunityId =
        d.opportunityId ?? "opp-" + hashOf({ tenantId: d.tenantId, provenanceSha256, family: d.targetFamily, key: idempotencyKey }).slice(0, 20);
      if (store.opportunities.some((o) => o.opportunityId === opportunityId)) {
        throw new AcquisitionError("OPPORTUNITY_EXISTS", "An opportunity with this opportunityId already exists.", { opportunityId });
      }
      const ranked = this.rankPriors(store, actor.tenantId);
      const familyPrior = ranked.find((p) => p.familyId === d.targetFamily);
      const at = this.iso();
      const evidenceOnly = d.sourceProvenance.substrateClaim === "SIMULATION_ONLY";
      let history = this.transition([], null, "DISCOVERED", actor.agentId, "Agent A discovery registered with provenance " + provenanceSha256.slice(0, 12));
      history = this.transition(history, "DISCOVERED", "QUEUED_FOR_VALIDATION", "workspace-a", "Queued for isolated Agent B validation.");
      const record = this.replaceOpportunity(store, {
        schema: OPPORTUNITY_RECORD_SCHEMA,
        opportunityId,
        tenantId: actor.tenantId,
        discoveredByAgentId: actor.agentId,
        sourceProvenance: d.sourceProvenance,
        provenanceSha256,
        targetFamily: d.targetFamily,
        size: d.size,
        seed: d.seed,
        hypothesis: d.hypothesis,
        status: "QUEUED_FOR_VALIDATION",
        statusHistory: history,
        priorScoreAtDiscovery: familyPrior ? familyPrior.outcomesPerSec : 0,
        priorRankAtDiscovery: familyPrior ? familyPrior.priorRank : 0,
        evidenceOnly,
        validationResult: null,
        workspaceDecision: null,
        outreachApprovalIds: [],
        outreachAuthorizations: 0,
        externalCommunicationAllowed: false,
        externalCommitmentAllowed: false,
        createdAt: at,
        updatedAt: at,
      });
      store.idempotency.push({
        tenantId: actor.tenantId,
        operation: "DISCOVER",
        idempotencyKey,
        requestSha256,
        subjectId: opportunityId,
        responseStatus: 201,
      });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        opportunityId,
        eventKind: "DISCOVERY_REGISTERED",
        fromStatus: null,
        toStatus: "DISCOVERED",
        actorId: actor.agentId,
        reason:
          "Provenance digest bound; substrate claim " +
          d.sourceProvenance.substrateClaim +
          (evidenceOnly ? " (evidenceOnly)" : "") +
          "; priorScoreAtDiscovery=" +
          String(record.priorScoreAtDiscovery),
        subjectSha256: record.recordSha256,
        costCpuMs: 0,
      });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        opportunityId,
        eventKind: "QUEUED_FOR_VALIDATION",
        fromStatus: "DISCOVERED",
        toStatus: "QUEUED_FOR_VALIDATION",
        actorId: "workspace-a",
        reason: "Queued for isolated Agent B validation.",
        subjectSha256: record.recordSha256,
        costCpuMs: 0,
      });
      this.appendFeedback(store, {
        tenantId: actor.tenantId,
        opportunityId,
        familyId: d.targetFamily,
        kind: "DISCOVERY_RECORDED",
        verifiedUsefulOutcomes: 0,
        observedOutcomesPerSec: 0,
        priorOutcomesPerSecBefore: record.priorScoreAtDiscovery,
        priorOutcomesPerSecAfter: record.priorScoreAtDiscovery,
      });
      this.commitStore(store);
      return { opportunity: record, replayed: false, httpStatus: 201 };
    });
  }

  async rankDiscoveryQueue(tenantId: string): Promise<DiscoveryQueueRanking> {
    return this.withLock(() => {
      const store = this.loadStore();
      const familyPriors = this.rankPriors(store, tenantId);
      const rankOf = (f: CpuFamilyId) => familyPriors.find((p) => p.familyId === f);
      const queued = store.opportunities.filter((o) => o.tenantId === tenantId && o.status === "QUEUED_FOR_VALIDATION");
      const sorted = [...queued].sort((a, b) => {
        const ra = rankOf(a.targetFamily)?.priorRank ?? 99;
        const rb = rankOf(b.targetFamily)?.priorRank ?? 99;
        if (ra !== rb) return ra - rb;
        return a.createdAt.localeCompare(b.createdAt) || a.opportunityId.localeCompare(b.opportunityId);
      });
      return deepFreeze({
        tenantId,
        rankedOpportunities: sorted.map((o, i) => ({
          opportunity: o,
          queueRank: i + 1,
          familyPriorRank: rankOf(o.targetFamily)?.priorRank ?? 0,
          familyOutcomesPerSec: rankOf(o.targetFamily)?.outcomesPerSec ?? 0,
        })),
        familyPriors,
        rankingBasis: familyPriors.some((p) => p.sampleCount > 0)
          ? "LEARNED_VERIFIED_CPU_LIVE_OUTCOMES_PER_SEC"
          : "COLD_DECLARED_FAMILY_ORDER",
      });
    });
  }

  async listTenantOpportunities(tenantId: string): Promise<readonly OpportunityRecord[]> {
    return this.withLock(() => this.loadStore().opportunities.filter((o) => o.tenantId === tenantId));
  }

  async getOpportunity(tenantId: string, opportunityId: string): Promise<OpportunityRecord> {
    return this.withLock(() => this.findOpportunity(this.loadStore(), tenantId, opportunityId));
  }

  async listFeedbackEvents(tenantId: string): Promise<readonly AcquisitionFeedbackEvent[]> {
    return this.withLock(() => this.loadStore().feedbackEvents.filter((e) => e.tenantId === tenantId));
  }

  async listAudit(tenantId?: string): Promise<readonly AcquisitionAuditEntry[]> {
    return this.withLock(() => {
      const entries = this.loadStore().auditEntries;
      return tenantId ? entries.filter((e) => e.tenantId === tenantId) : entries;
    });
  }

  // -------------------------------------------------------------------------
  // Validation (Agent B) + Workspace A decision + feedback loop
  // -------------------------------------------------------------------------

  async validateInIsolatedWorkbench(actor: AcquisitionActor, input: ValidateInput): Promise<ValidateResult> {
    const faultMode: ValidationFaultMode = input.faultMode ?? "NONE";
    if (!isFaultMode(faultMode)) throw new AcquisitionError("INVALID_DISCOVERY", "Unknown validation fault mode.");
    const repeats = input.repeats === undefined ? 3 : Number(input.repeats);
    if (!Number.isInteger(repeats) || repeats < 1 || repeats > 10) {
      throw new AcquisitionError("INVALID_DISCOVERY", "repeats must be an integer in [1, 10].");
    }
    const idempotencyKey = str(input.idempotencyKey);

    const started = await this.withLock(() => {
      const store = this.loadStore();
      if (idempotencyKey) {
        const prior = store.idempotency.find(
          (i) => i.tenantId === actor.tenantId && i.operation === "VALIDATE" && i.idempotencyKey === idempotencyKey
        );
        if (prior) {
          if (prior.requestSha256 !== hashOf({ opportunityId: input.opportunityId, faultMode, repeats })) {
            throw new AcquisitionError("IDEMPOTENCY_CONFLICT", "Idempotency-Key was already used with a different validation.");
          }
          const opp = this.findOpportunity(store, actor.tenantId, prior.subjectId);
          const fb = [...store.feedbackEvents]
            .reverse()
            .find((e) => e.opportunityId === opp.opportunityId && e.kind !== "DISCOVERY_RECORDED" && !e.kind.startsWith("OUTREACH"));
          if (opp.validationResult && opp.workspaceDecision && fb) {
            return { replay: { opp, fb } as const };
          }
        }
      }
      const opp = this.findOpportunity(store, actor.tenantId, input.opportunityId);
      if (opp.status !== "QUEUED_FOR_VALIDATION") {
        throw new AcquisitionError("INVALID_STATE", "Only opportunities QUEUED_FOR_VALIDATION can be validated.", {
          status: opp.status,
        });
      }
      const history = this.transition(opp.statusHistory, opp.status, "VALIDATING", actor.agentId, "Agent B isolated validation started.");
      const next = this.replaceOpportunity(store, { ...this.payloadOf(opp), status: "VALIDATING", statusHistory: history, updatedAt: this.iso() });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        opportunityId: opp.opportunityId,
        eventKind: "VALIDATION_STARTED",
        fromStatus: "QUEUED_FOR_VALIDATION",
        toStatus: "VALIDATING",
        actorId: actor.agentId,
        reason: "Agent B isolated Workbench validation on CPU_LIVE family " + opp.targetFamily + " (faultMode=" + faultMode + ")",
        subjectSha256: next.recordSha256,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return { replay: null, opp: next } as const;
    });

    if (started.replay) {
      const { opp, fb } = started.replay;
      const store = await this.withLock(() => this.loadStore());
      return deepFreeze({
        opportunity: opp,
        validationResult: opp.validationResult as ValidationResult,
        decision: opp.workspaceDecision as WorkspaceDecision,
        feedbackEvent: fb,
        familyPriors: this.rankPriors(store, actor.tenantId),
        replayed: true,
      });
    }

    const opp = started.opp as OpportunityRecord;
    const run = runAgentBValidation(
      opp.targetFamily,
      opp.size,
      opp.seed,
      "m190-" + opp.opportunityId,
      repeats,
      faultMode,
      opp.sourceProvenance.substrateClaim
    );
    const validationId = "val-" + hashOf({ opportunityId: opp.opportunityId, at: this.iso(), n: crypto.randomBytes(4).toString("hex") }).slice(0, 16);
    const resultPayload: ValidationResultPayload = {
      schema: VALIDATION_RESULT_SCHEMA,
      contract: ACQUISITION_INTELLIGENCE_CONTRACT,
      validationId,
      opportunityId: opp.opportunityId,
      tenantId: opp.tenantId,
      validatedBy: "agent-b-isolated-workbench",
      executionSubstrate: "CPU_LIVE",
      oracle: "m172-independent-reference-oracle",
      coreValueMetric: CORE_VALUE_METRIC,
      faultMode,
      familyId: opp.targetFamily,
      size: opp.size,
      seed: opp.seed,
      workloadId: run.workloadId,
      inputSha256: run.inputSha256,
      baselineStrategyId: run.baselineStrategyId,
      selectedStrategyId: run.selectedStrategyId,
      characterization: run.characterization,
      delivered: run.delivered,
      characterizationCpuMs: run.characterizationCpuMs,
      totalValidationCpuMs: run.totalValidationCpuMs,
      verifiedUsefulOutcomes: run.verifiedUsefulOutcomes,
      outcomesPerSec: run.outcomesPerSec,
      committedChargeMs: run.verdict === "VERIFIED_BIT_EXACT" && run.delivered ? run.delivered.totalComputeCostCpuMs : 0,
      unverifiedAdmissions: 0,
      badCharges: 0,
      priorEligible: run.verdict === "VERIFIED_BIT_EXACT" && opp.sourceProvenance.substrateClaim === "CPU_LIVE",
      verdict: run.verdict,
      failureReason: run.failureReason,
      failureDetail: run.failureDetail,
      validatedAt: this.iso(),
    };

    return this.withLock(() => {
      const store = this.loadStore();
      const secret = this.secret();
      const current = this.findOpportunity(store, actor.tenantId, opp.opportunityId);
      const validationResult = sealValidationResult(secret, resultPayload);
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        opportunityId: opp.opportunityId,
        eventKind: run.verdict === "VERIFIED_BIT_EXACT" ? "VALIDATION_VERIFIED" : "VALIDATION_REJECTED",
        fromStatus: "VALIDATING",
        toStatus: "VALIDATING",
        actorId: "agent-b-isolated-workbench",
        reason:
          "verdict=" +
          run.verdict +
          (run.failureReason ? " reason=" + run.failureReason : "") +
          " verifiedUsefulOutcomes=" +
          String(run.verifiedUsefulOutcomes) +
          " outcomesPerSec=" +
          String(run.outcomesPerSec),
        subjectSha256: validationResult.resultSha256,
        costCpuMs: run.totalValidationCpuMs,
      });
      const decided = this.applyWorkspaceDecision(store, current, validationResult, actor, idempotencyKey, { faultMode, repeats });
      this.commitStore(store);
      return deepFreeze({ ...decided, replayed: false });
    });
  }

  /** Workspace A decision, applied inside the committing lock. */
  private applyWorkspaceDecision(
    store: MutableStore,
    current: OpportunityRecord,
    validationResult: ValidationResult,
    actor: AcquisitionActor,
    idempotencyKey: string,
    req: { faultMode: ValidationFaultMode; repeats: number }
  ): Omit<ValidateResult, "replayed"> {
    const verified = validationResult.verdict === "VERIFIED_BIT_EXACT" && verifyValidationResultSeal(this.secret(), validationResult);
    const evidenceOnly = validationResult.verdict === "EVIDENCE_ONLY_SIMULATION";
    const before = this.priorOf(store, current.tenantId, current.targetFamily);
    let outcome: WorkspaceDecisionOutcome;
    let nextStatus: OpportunityStatus;
    let priorUpdated = false;
    let after = before;
    let reason: string;

    if (verified && validationResult.priorEligible) {
      const prevVerified = before.verifiedOutcomeCount;
      const newVerified = prevVerified + validationResult.verifiedUsefulOutcomes;
      const weighted =
        prevVerified === 0
          ? validationResult.outcomesPerSec
          : (before.outcomesPerSec * prevVerified + validationResult.outcomesPerSec * validationResult.verifiedUsefulOutcomes) / newVerified;
      const sampleCount = before.sampleCount + 1;
      const rejected = before.rejectedValidationCount;
      after = {
        ...before,
        outcomesPerSec: round6(weighted),
        sampleCount,
        verifiedOutcomeCount: newVerified,
        validationPassRate: round6(sampleCount / (sampleCount + rejected)),
        lastUpdatedAt: this.iso(),
      };
      this.putPrior(store, after);
      outcome = "PROMOTED";
      nextStatus = "VALIDATED_PROMOTED";
      priorUpdated = true;
      reason = "Agent B bit-exact CPU_LIVE verification accepted; discovery prior updated from verified outcomes/s.";
    } else if (evidenceOnly) {
      outcome = "RECORDED_EVIDENCE_ONLY";
      nextStatus = "VALIDATED_REJECTED";
      reason = "SIMULATION_ONLY opportunity recorded as evidenceOnly; not promoted and priors unchanged.";
    } else {
      const rejected = before.rejectedValidationCount + 1;
      after = {
        ...before,
        rejectedValidationCount: rejected,
        validationPassRate: before.sampleCount + rejected > 0 ? round6(before.sampleCount / (before.sampleCount + rejected)) : 0,
      };
      this.putPrior(store, after);
      outcome = "REJECTED";
      nextStatus = "VALIDATED_REJECTED";
      reason =
        "Agent B validation rejected (" +
        String(validationResult.failureReason) +
        "); 0 unverified admissions, 0 bad charges, 0 prior inflation.";
    }

    const decision = sealWorkspaceDecision({
      schema: WORKSPACE_DECISION_SCHEMA,
      decisionId: "dec-" + hashOf({ validationId: validationResult.validationId, outcome }).slice(0, 16),
      decidedBy: "workspace-a",
      tenantId: current.tenantId,
      opportunityId: current.opportunityId,
      validationId: validationResult.validationId,
      validationResultSha256: validationResult.resultSha256,
      validationVerdict: validationResult.verdict,
      outcome,
      priorUpdated,
      priorOutcomesPerSecBefore: before.outcomesPerSec,
      priorOutcomesPerSecAfter: after.outcomesPerSec,
      acquisitionGate: ACQUISITION_GATE_STATUS,
      reason,
      decidedAt: this.iso(),
    });
    this.refreshPriorRanks(store, current.tenantId);
    const history = this.transition(current.statusHistory, "VALIDATING", nextStatus, "workspace-a", reason);
    const opportunity = this.replaceOpportunity(store, {
      ...this.payloadOf(current),
      status: nextStatus,
      statusHistory: history,
      validationResult,
      workspaceDecision: decision,
      updatedAt: this.iso(),
    });
    this.appendAudit(store, {
      tenantId: current.tenantId,
      opportunityId: current.opportunityId,
      eventKind: "WORKSPACE_DECIDED",
      fromStatus: "VALIDATING",
      toStatus: nextStatus,
      actorId: "workspace-a",
      reason: outcome + ": " + reason,
      subjectSha256: decision.decisionSha256,
      costCpuMs: 0,
    });
    if (priorUpdated) {
      this.appendAudit(store, {
        tenantId: current.tenantId,
        opportunityId: current.opportunityId,
        eventKind: "PRIOR_UPDATED",
        fromStatus: nextStatus,
        toStatus: nextStatus,
        actorId: "workspace-a",
        reason:
          "Discovery prior " +
          current.targetFamily +
          " outcomesPerSec " +
          String(before.outcomesPerSec) +
          " -> " +
          String(after.outcomesPerSec),
        subjectSha256: null,
        costCpuMs: 0,
      });
    }
    const fbKind: FeedbackEventKind = priorUpdated
      ? "PRIOR_UPDATED"
      : evidenceOnly
        ? "PRIOR_UNCHANGED_EVIDENCE_ONLY"
        : "PRIOR_UNCHANGED_REJECTED";
    this.appendFeedback(store, {
      tenantId: current.tenantId,
      opportunityId: current.opportunityId,
      familyId: current.targetFamily,
      kind: verified ? "VALIDATION_VERIFIED" : "VALIDATION_REJECTED",
      verifiedUsefulOutcomes: validationResult.verifiedUsefulOutcomes,
      observedOutcomesPerSec: validationResult.outcomesPerSec,
      priorOutcomesPerSecBefore: before.outcomesPerSec,
      priorOutcomesPerSecAfter: after.outcomesPerSec,
    });
    const feedbackEvent = this.appendFeedback(store, {
      tenantId: current.tenantId,
      opportunityId: current.opportunityId,
      familyId: current.targetFamily,
      kind: fbKind,
      verifiedUsefulOutcomes: validationResult.verifiedUsefulOutcomes,
      observedOutcomesPerSec: validationResult.outcomesPerSec,
      priorOutcomesPerSecBefore: before.outcomesPerSec,
      priorOutcomesPerSecAfter: after.outcomesPerSec,
    });
    if (idempotencyKey) {
      store.idempotency.push({
        tenantId: actor.tenantId,
        operation: "VALIDATE",
        idempotencyKey,
        requestSha256: hashOf({ opportunityId: current.opportunityId, faultMode: req.faultMode, repeats: req.repeats }),
        subjectId: current.opportunityId,
        responseStatus: 200,
      });
    }
    return { opportunity, validationResult, decision, feedbackEvent, familyPriors: this.rankPriors(store, current.tenantId) };
  }

  /** Explicit Workspace A decision lookup for an already validated opportunity. */
  async decideWorkspaceAction(actor: AcquisitionActor, opportunityId: string): Promise<WorkspaceDecision> {
    return this.withLock(() => {
      const opp = this.findOpportunity(this.loadStore(), actor.tenantId, opportunityId);
      if (!opp.workspaceDecision) {
        throw new AcquisitionError("INVALID_STATE", "Opportunity has not been validated yet.", { status: opp.status });
      }
      return opp.workspaceDecision;
    });
  }

  // -------------------------------------------------------------------------
  // Human outreach approval & fail-closed outreach gate
  // -------------------------------------------------------------------------

  async recordHumanOutreachApproval(
    actor: AcquisitionActor,
    input: HumanOutreachApprovalInput
  ): Promise<{ readonly opportunity: OpportunityRecord; readonly approval: HumanOutreachApprovalRecord }> {
    return this.withLock(() => {
      const store = this.loadStore();
      const secret = this.secret();
      const opp = this.findOpportunity(store, actor.tenantId, input.opportunityId);
      const reject = (code: "INVALID_APPROVAL" | "INVALID_STATE", message: string): never => {
        this.appendAudit(store, {
          tenantId: actor.tenantId,
          opportunityId: opp.opportunityId,
          eventKind: "OUTREACH_APPROVAL_REJECTED",
          fromStatus: opp.status,
          toStatus: opp.status,
          actorId: actor.agentId,
          reason: code + ": " + message,
          subjectSha256: null,
          costCpuMs: 0,
        });
        this.commitStore(store);
        throw new AcquisitionError(code, message, { opportunityId: opp.opportunityId });
      };
      if (actor.role !== "ADMIN") reject("INVALID_APPROVAL", "Only an ADMIN principal may record a human outreach approval.");
      if (!str(input.approvedBy) || !str(input.reason)) reject("INVALID_APPROVAL", "approvedBy and reason are required.");
      if (opp.status !== "VALIDATED_PROMOTED" && opp.status !== "AWAITING_HUMAN_OUTREACH_APPROVAL") {
        reject("INVALID_STATE", "Only VALIDATED_PROMOTED opportunities can receive outreach approval.");
      }
      if (input.evidenceSha256 !== opp.sourceProvenance.evidenceSha256) {
        reject("INVALID_APPROVAL", "Approval evidenceSha256 does not match the opportunity provenance.");
      }
      const scope: OutreachScope = input.scope ?? "EXTERNAL_OUTREACH";
      if (!isOutreachScope(scope)) reject("INVALID_APPROVAL", "Unknown outreach scope.");
      const approval = signOutreachApproval(secret, {
        schema: HUMAN_OUTREACH_APPROVAL_SCHEMA,
        approvalId: "appr-" + hashOf({ opportunityId: opp.opportunityId, at: this.iso(), n: crypto.randomBytes(4).toString("hex") }).slice(0, 16),
        tenantId: opp.tenantId,
        opportunityId: opp.opportunityId,
        evidenceSha256: opp.sourceProvenance.evidenceSha256,
        provenanceSha256: opp.provenanceSha256,
        scope,
        approvedBy: str(input.approvedBy),
        reason: str(input.reason),
        approvedAt: this.iso(),
      });
      store.approvals.push(approval);
      const opportunity = this.replaceOpportunity(store, {
        ...this.payloadOf(opp),
        outreachApprovalIds: [...opp.outreachApprovalIds, approval.approvalId],
        updatedAt: this.iso(),
      });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        opportunityId: opp.opportunityId,
        eventKind: "OUTREACH_APPROVAL_RECORDED",
        fromStatus: opp.status,
        toStatus: opp.status,
        actorId: actor.agentId,
        reason: "Human outreach approval recorded by " + approval.approvedBy + " (scope " + scope + "); no outbound call performed.",
        subjectSha256: hashOf(approval),
        costCpuMs: 0,
      });
      this.commitStore(store);
      return { opportunity, approval };
    });
  }

  async requestExternalOutreach(actor: AcquisitionActor, input: OutreachRequestInput): Promise<OutreachRequestResult> {
    return this.withLock(() => {
      const store = this.loadStore();
      const secret = this.secret();
      const opp = this.findOpportunity(store, actor.tenantId, input.opportunityId);
      const scope: OutreachScope = input.scope ?? "EXTERNAL_OUTREACH";
      let approval: HumanOutreachApprovalRecord | null = null;
      let supplied = false;
      if (input.approval !== undefined && input.approval !== null) {
        supplied = true;
        if (isPlainObject(input.approval)) approval = input.approval as unknown as HumanOutreachApprovalRecord;
      } else if (str(input.approvalId)) {
        supplied = true;
        approval = store.approvals.find((a) => a.approvalId === str(input.approvalId) && a.tenantId === actor.tenantId) ?? null;
      }

      let outcome: OutreachDecisionOutcome;
      let code: OutreachDecision["code"];
      let reason: string;
      if (opp.status !== "VALIDATED_PROMOTED" && opp.status !== "AWAITING_HUMAN_OUTREACH_APPROVAL") {
        outcome = "BLOCKED_OPPORTUNITY_NOT_PROMOTED";
        code = "OPPORTUNITY_NOT_PROMOTED";
        reason = "Only VALIDATED_PROMOTED opportunities may be considered for external outreach.";
      } else if (!supplied) {
        outcome = "BLOCKED_HUMAN_APPROVAL_REQUIRED";
        code = "HUMAN_APPROVAL_REQUIRED";
        reason = "External outreach requires an explicit signed human approval record.";
      } else if (
        !approval ||
        approval.schema !== HUMAN_OUTREACH_APPROVAL_SCHEMA ||
        typeof approval.signature !== "string" ||
        !verifyOutreachApprovalSeal(secret, approval)
      ) {
        outcome = "BLOCKED_INVALID_APPROVAL";
        code = "INVALID_APPROVAL";
        reason = "Human outreach approval is missing, forged or fails HMAC-SHA256 verification.";
      } else if (
        approval.tenantId !== opp.tenantId ||
        approval.opportunityId !== opp.opportunityId ||
        approval.evidenceSha256 !== opp.sourceProvenance.evidenceSha256 ||
        approval.provenanceSha256 !== opp.provenanceSha256 ||
        approval.scope !== scope ||
        !store.approvals.some((a) => a.approvalId === approval?.approvalId && a.signature === approval?.signature)
      ) {
        outcome = "BLOCKED_INVALID_APPROVAL";
        code = "INVALID_APPROVAL";
        reason = "Human outreach approval does not match this opportunity, provenance digest, scope or recorded approval.";
      } else {
        outcome = "AUTHORIZED_RECORDED_NOT_EXECUTED";
        code = "AUTHORIZED";
        reason = "Explicit human approval verified; authorization recorded. No outbound communication is executed by this module.";
      }
      const authorized = outcome === "AUTHORIZED_RECORDED_NOT_EXECUTED";
      const decision = sealOutreachDecision({
        schema: OUTREACH_DECISION_SCHEMA,
        outreachDecisionId: "out-" + hashOf({ opportunityId: opp.opportunityId, at: this.iso(), n: crypto.randomBytes(4).toString("hex") }).slice(0, 16),
        tenantId: opp.tenantId,
        opportunityId: opp.opportunityId,
        scope,
        approvalId: approval && typeof approval.approvalId === "string" ? approval.approvalId : null,
        outcome,
        code,
        authorized,
        executed: false,
        outboundNetworkCalls: 0,
        externalCommunicationAllowed: false,
        externalCommitmentAllowed: false,
        acquisitionGate: ACQUISITION_GATE_STATUS,
        reason,
        decidedAt: this.iso(),
      });
      store.outreachDecisions.push(decision);
      let opportunity = opp;
      if (!authorized && opp.status === "VALIDATED_PROMOTED") {
        const history = this.transition(opp.statusHistory, opp.status, "AWAITING_HUMAN_OUTREACH_APPROVAL", "workspace-a", reason);
        opportunity = this.replaceOpportunity(store, {
          ...this.payloadOf(opp),
          status: "AWAITING_HUMAN_OUTREACH_APPROVAL",
          statusHistory: history,
          updatedAt: this.iso(),
        });
      } else if (authorized) {
        opportunity = this.replaceOpportunity(store, {
          ...this.payloadOf(opp),
          outreachAuthorizations: opp.outreachAuthorizations + 1,
          updatedAt: this.iso(),
        });
      }
      this.appendAudit(store, {
        tenantId: opp.tenantId,
        opportunityId: opp.opportunityId,
        eventKind: authorized ? "OUTREACH_AUTHORIZED_NOT_EXECUTED" : "OUTREACH_BLOCKED",
        fromStatus: opp.status,
        toStatus: opportunity.status,
        actorId: actor.agentId,
        reason: outcome + ": " + reason,
        subjectSha256: decision.decisionSha256,
        costCpuMs: 0,
      });
      this.appendFeedback(store, {
        tenantId: opp.tenantId,
        opportunityId: opp.opportunityId,
        familyId: opp.targetFamily,
        kind: authorized ? "OUTREACH_AUTHORIZED_NOT_EXECUTED" : "OUTREACH_BLOCKED",
        verifiedUsefulOutcomes: 0,
        observedOutcomesPerSec: 0,
        priorOutcomesPerSecBefore: this.priorOf(store, opp.tenantId, opp.targetFamily).outcomesPerSec,
        priorOutcomesPerSecAfter: this.priorOf(store, opp.tenantId, opp.targetFamily).outcomesPerSec,
      });
      this.commitStore(store);
      return { opportunity, decision };
    });
  }

  async archiveOpportunity(actor: AcquisitionActor, opportunityId: string, reason: string): Promise<OpportunityRecord> {
    return this.withLock(() => {
      const store = this.loadStore();
      const opp = this.findOpportunity(store, actor.tenantId, opportunityId);
      if (opp.status === "ARCHIVED" || opp.status === "VALIDATING") {
        throw new AcquisitionError("INVALID_STATE", "Opportunity cannot be archived from " + opp.status + ".");
      }
      const history = this.transition(opp.statusHistory, opp.status, "ARCHIVED", actor.agentId, str(reason) || "Archived.");
      const next = this.replaceOpportunity(store, { ...this.payloadOf(opp), status: "ARCHIVED", statusHistory: history, updatedAt: this.iso() });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        opportunityId,
        eventKind: "ARCHIVED",
        fromStatus: opp.status,
        toStatus: "ARCHIVED",
        actorId: actor.agentId,
        reason: str(reason) || "Archived.",
        subjectSha256: next.recordSha256,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return next;
    });
  }

  // -------------------------------------------------------------------------
  // Integrity & evidence
  // -------------------------------------------------------------------------

  async verifyIntegrity(): Promise<IntegrityReport> {
    return this.withLock(() => {
      const store = this.loadStore();
      const chain = verifyAcquisitionAuditChain(store.auditEntries);
      const storeSha256 = fs.existsSync(this.storePath)
        ? (JSON.parse(fs.readFileSync(this.storePath, "utf8")) as AcquisitionStoreFile).storeSha256
        : sealStoreFile(this.storePayload(store)).storeSha256;
      return {
        ok: true,
        epoch: store.epoch,
        storeSha256,
        auditEntryCount: store.auditEntries.length,
        auditHeadSha256: chain.headSha256,
        opportunityCount: store.opportunities.length,
      };
    });
  }

  async exportEvidenceBundle(): Promise<AcquisitionEvidenceBundle> {
    return this.withLock(() => {
      const store = this.loadStore();
      const chain = verifyAcquisitionAuditChain(store.auditEntries);
      const storeSha256 = fs.existsSync(this.storePath)
        ? (JSON.parse(fs.readFileSync(this.storePath, "utf8")) as AcquisitionStoreFile).storeSha256
        : sealStoreFile(this.storePayload(store)).storeSha256;
      const counts = emptyStatusCounts();
      for (const o of store.opportunities) counts[o.status] += 1;
      let outcomes = 0;
      let cost = 0;
      const perFamily: FamilyAcquisitionSummary[] = VALID_CPU_FAMILIES.map((familyId) => {
        let fOut = 0;
        let fCost = 0;
        for (const o of store.opportunities) {
          const v = o.validationResult;
          if (o.targetFamily === familyId && v && v.verdict === "VERIFIED_BIT_EXACT" && v.delivered) {
            fOut += v.verifiedUsefulOutcomes;
            fCost += v.delivered.totalComputeCostCpuMs;
          }
        }
        outcomes += fOut;
        cost += fCost;
        return { familyId, verifiedUsefulOutcomes: fOut, deliveredComputeCostCpuMs: round3(fCost), outcomesPerSec: outcomesPerSecond(fOut, fCost) };
      });
      const tenants = [...new Set(store.opportunities.map((o) => o.tenantId))];
      const priors = tenants.flatMap((t) => this.rankPriors(store, t));
      const payload = {
        schema: ACQUISITION_EVIDENCE_SCHEMA,
        contract: ACQUISITION_INTELLIGENCE_CONTRACT,
        boundaryStrip: BOUNDARY_STRIP,
        truthBoundaries: TRUTH_BOUNDARIES,
        externalInteractionPolicy: EXTERNAL_INTERACTION_POLICY,
        acquisitionGate: ACQUISITION_GATE_STATUS,
        coreValueMetric: CORE_VALUE_METRIC,
        epoch: store.epoch,
        storeSha256,
        auditEntryCount: store.auditEntries.length,
        auditHeadSha256: chain.headSha256,
        integrityVerified: chain.ok,
        opportunityCount: store.opportunities.length,
        countsByStatus: counts,
        verifiedUsefulOutcomes: outcomes,
        deliveredComputeCostCpuMs: round3(cost),
        reconciledOutcomesPerSec: outcomesPerSecond(outcomes, cost),
        perFamily,
        unverifiedAdmissions: 0 as const,
        badCharges: 0 as const,
        externalCommunicationsExecuted: 0 as const,
        externalCommitmentsExecuted: 0 as const,
        opportunities: store.opportunities,
        priors,
        feedbackEvents: store.feedbackEvents,
        honestScopeLimits: ACQUISITION_HONEST_SCOPE_LIMITS,
      };
      return deepFreeze({ ...payload, bundleSha256: hashOf(payload) });
    });
  }
}
