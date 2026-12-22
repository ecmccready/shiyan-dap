/**
 * M191 - CommercialProgressionService & atomic persisted store
 * (aethel.commercial-progression/1).
 *
 *   createEngagement                           enters at COMMERCIAL_ENTRY (vertical-isolated, tenant-scoped, idempotent)
 *   advanceToWorkspaceA                        COMMERCIAL_ENTRY -> WORKSPACE_A_INTAKE (declared compute scope + budget)
 *   executeWorkbenchB                          WORKSPACE_A_INTAKE -> WORKBENCH_B_EXECUTION -> PROOF_EVIDENCE (real CPU_LIVE)
 *   attachVirtualSiliconEvidence               optional SIMULATION_ONLY evidenceOnly evidence, PROOF_EVIDENCE / ACCEPTANCE_REVIEW only
 *   submitForAcceptance                        PROOF_EVIDENCE -> ACCEPTANCE_REVIEW (requires verified bit-exact CPU_LIVE proof)
 *   requestExternalCommitment                  fail-closed human-approval gate; never executes external comms or billing
 *   recordHumanCommitmentApproval              ADMIN records a signed HumanCommitmentApproval bound to engagement + proof
 *   approvePaidConversionAndReturnToWorkspaceA ACCEPTANCE_REVIEW -> PAID_CONVERSION_APPROVAL -> WORKSPACE_A_ACTIVE_LOOP
 *   declineEngagement                          ACCEPTANCE_REVIEW -> CLOSED_DECLINED
 *   attestExternalCustomerProof                explicit ADMIN human attestation of an external customer proof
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
  ACCEPTANCE_RECORD_SCHEMA,
  BOUNDARY_STRIP,
  COMMERCIAL_HONEST_SCOPE_LIMITS,
  COMMERCIAL_PROGRESSION_CONTRACT,
  CORE_VALUE_METRIC,
  CUSTOMER_PIPELINE_STAGES,
  ENGAGEMENT_RECORD_SCHEMA,
  EXTERNAL_INTERACTION_POLICY,
  FRONT_DOOR_VERTICAL,
  HUMAN_COMMITMENT_APPROVAL_SCHEMA,
  PROGRESSION_AUDIT_GENESIS,
  PROGRESSION_AUDIT_SCHEMA,
  PROGRESSION_EVIDENCE_SCHEMA,
  PROGRESSION_STORE_SCHEMA,
  REQUIRED_EXTERNAL_CUSTOMER_PROOFS,
  TRUTH_BOUNDARIES,
  VALID_CPU_FAMILIES,
  VIRTUAL_SILICON_EVIDENCE_SCHEMA,
  WORKBENCH_PROOF_SCHEMA,
  COMMITMENT_DECISION_SCHEMA,
  ProgressionError,
  deepFreeze,
  emptyStageCounts,
  emptyVerticalCounts,
  hashOf,
  isCommitmentScope,
  isCommercialVertical,
  isCpuFamilyId,
  isWorkloadKind,
  outcomesPerSecond,
  round3,
  sealAcceptanceRecord,
  sealAuditEntry,
  sealCommitmentDecision,
  sealEngagement,
  sealStoreFile,
  sealVirtualSiliconEvidence,
  signCommitmentApproval,
  signExternalAttestation,
  signWorkbenchProof,
  verifyAcceptanceRecordSeal,
  verifyCommitmentApprovalSeal,
  verifyCommitmentDecisionSeal,
  verifyEngagementSeal,
  verifyExternalAttestationSeal,
  verifyProgressionAuditChain,
  verifyStoreFileSeal,
  verifyVirtualSiliconEvidenceSeal,
  verifyWorkbenchProofSeal,
  type AcceptanceRecord,
  type AcceptanceRecordPayload,
  type AcquisitionGateSummary,
  type CommercialEngagementRecord,
  type CommercialEngagementRecordPayload,
  type CommercialStage,
  type CommercialVertical,
  type CommitmentDecision,
  type CommitmentDecisionOutcome,
  type CommitmentScope,
  type CpuFamilyId,
  type DeclaredComputeScope,
  type ExternalCustomerProofAttestation,
  type HumanCommitmentApproval,
  type ProgressionAuditEntry,
  type ProgressionAuditEventKind,
  type ProgressionEvidenceBundle,
  type ProgressionIdempotencyRecord,
  type ProgressionStoreFile,
  type StageTransition,
  type WorkbenchExecutionProof,
  type WorkbenchExecutionProofPayload,
  type WorkloadKind,
} from "./contract";

export interface ProgressionActor {
  readonly agentId: string;
  readonly tenantId: string;
  readonly role: string;
}

export interface CreateEngagementInput {
  readonly engagement: unknown;
  readonly idempotencyKey: string;
}

export interface CreateEngagementResult {
  readonly engagement: CommercialEngagementRecord;
  readonly replayed: boolean;
  readonly httpStatus: number;
}

export interface AdvanceWorkspaceAInput {
  readonly engagementId: string;
  readonly vertical?: unknown;
  readonly familyId?: unknown;
  readonly size?: unknown;
  readonly seed?: unknown;
  readonly repeats?: unknown;
  readonly budgetCeilingCpuMs?: unknown;
}

export type ExecutionFaultMode = "NONE" | "CORRUPTED_OUTPUT" | "EXECUTION_FAULT";

export interface ExecuteWorkbenchBInput {
  readonly engagementId: string;
  readonly vertical?: unknown;
  readonly faultMode?: ExecutionFaultMode;
  readonly idempotencyKey?: string;
}

export interface ExecuteWorkbenchBResult {
  readonly engagement: CommercialEngagementRecord;
  readonly proof: WorkbenchExecutionProof;
  readonly replayed: boolean;
}

export interface AttachVirtualSiliconInput {
  readonly engagementId: string;
  readonly evidence: unknown;
}

export interface CommitmentApprovalInput {
  readonly engagementId: string;
  readonly approvedBy: string;
  readonly scope: unknown;
  readonly dealId?: unknown;
  readonly proofBundleSha256: string;
}

export interface CommitmentRequestInput {
  readonly engagementId: string;
  readonly scope?: unknown;
  readonly approvalId?: string | null;
  readonly approval?: unknown;
}

export interface CommitmentRequestResult {
  readonly engagement: CommercialEngagementRecord;
  readonly decision: CommitmentDecision;
}

export interface PaidConversionInput {
  readonly engagementId: string;
  readonly approvalId?: string | null;
  readonly approval?: unknown;
}

export interface PaidConversionResult {
  readonly engagement: CommercialEngagementRecord;
  readonly approval: HumanCommitmentApproval;
  readonly stagesTraversed: readonly CommercialStage[];
  readonly acquisitionGate: AcquisitionGateSummary;
}

export interface ExternalAttestationInput {
  readonly engagementId: string;
  readonly attestedBy: string;
  readonly proofSha256: string;
  readonly independentExternalCustomer: unknown;
}

export interface IntegrityReport {
  readonly ok: true;
  readonly epoch: number;
  readonly storeSha256: string;
  readonly auditEntryCount: number;
  readonly auditHeadSha256: string;
  readonly engagementCount: number;
}

interface MutableStore {
  epoch: number;
  engagements: CommercialEngagementRecord[];
  approvals: HumanCommitmentApproval[];
  attestations: ExternalCustomerProofAttestation[];
  idempotency: ProgressionIdempotencyRecord[];
  auditEntries: ProgressionAuditEntry[];
  updatedAt: string;
}

export interface ProgressionServiceOptions {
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

type WorkbenchRun = Omit<
  WorkbenchExecutionProofPayload,
  | "schema"
  | "proofId"
  | "engagementId"
  | "tenantId"
  | "vertical"
  | "executedBy"
  | "executionSubstrate"
  | "oracle"
  | "coreValueMetric"
  | "budgetCeilingCpuMs"
  | "withinBudget"
  | "unverifiedAdmissions"
  | "badCharges"
  | "executedAt"
>;

/**
 * Workbench B: real deterministic CPU_LIVE optimization. Every candidate M172 strategy is
 * characterized, the fastest bit-exact strategy is delivered again and independently verified.
 * outcomesPerSec = verified outcomes / (delivered CPU ms + independent verifier CPU ms).
 */
function runWorkbenchB(
  familyId: CpuFamilyId,
  size: number,
  seed: number,
  label: string,
  repeats: number,
  faultMode: ExecutionFaultMode
): WorkbenchRun {
  ensureJitWarmed();
  const workload = makeWorkload(familyId, size, seed, label);
  const baseline = baselineStrategyId(familyId);
  const order = [baseline, ...candidateStrategyIds(familyId).filter((s) => s !== baseline)];
  let characterizationCpuMs = 0;
  let baselineMedian = 0;
  let bestStrategy: string | null = null;
  let bestMedian = Number.POSITIVE_INFINITY;
  const base = {
    familyId,
    size,
    seed,
    repeats,
    workloadId: workload.workloadId,
    inputSha256: workload.inputSha256,
    baselineStrategyId: baseline,
  };
  try {
    if (faultMode === "EXECUTION_FAULT") throw new Error("injected execution fault in Workbench B");
    for (const s of order) {
      const m = executeMeasured(workload, s, repeats);
      const v = verifyIndependently(workload, m.output);
      characterizationCpuMs += m.totalCpuMs + v.verifierCpuMs;
      if (s === baseline) baselineMedian = m.medianCpuMs;
      if (v.verified && m.medianCpuMs < bestMedian) {
        bestMedian = m.medianCpuMs;
        bestStrategy = s;
      }
    }
  } catch {
    return {
      ...base,
      selectedStrategyId: null,
      baselineMedianCpuMs: round3(baselineMedian),
      selectedMedianCpuMs: 0,
      characterizationCpuMs: round3(characterizationCpuMs),
      deliveredCpuMs: 0,
      verifierCpuMs: 0,
      totalComputeCostCpuMs: 0,
      verifiedOutcomes: 0,
      outcomesPerSec: 0,
      expectedSha256: "",
      actualSha256: "",
      bitExact: false,
      verified: false,
      failureReason: "EXECUTION_FAULT",
    };
  }
  if (!bestStrategy) {
    return {
      ...base,
      selectedStrategyId: null,
      baselineMedianCpuMs: round3(baselineMedian),
      selectedMedianCpuMs: 0,
      characterizationCpuMs: round3(characterizationCpuMs),
      deliveredCpuMs: 0,
      verifierCpuMs: 0,
      totalComputeCostCpuMs: 0,
      verifiedOutcomes: 0,
      outcomesPerSec: 0,
      expectedSha256: "",
      actualSha256: "",
      bitExact: false,
      verified: false,
      failureReason: "NO_BIT_EXACT_STRATEGY",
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
  const ok = verdict.verified && faultMode !== "CORRUPTED_OUTPUT";
  return {
    ...base,
    selectedStrategyId: bestStrategy,
    baselineMedianCpuMs: round3(baselineMedian),
    selectedMedianCpuMs: round3(deliveredRun.medianCpuMs),
    characterizationCpuMs: round3(characterizationCpuMs),
    deliveredCpuMs: round3(deliveredRun.totalCpuMs),
    verifierCpuMs: round3(verdict.verifierCpuMs),
    totalComputeCostCpuMs: round3(cost),
    verifiedOutcomes: ok ? repeats : 0,
    outcomesPerSec: ok ? outcomesPerSecond(repeats, cost) : 0,
    expectedSha256: verdict.expectedSha256,
    actualSha256: verdict.actualSha256,
    bitExact: ok,
    verified: ok,
    failureReason: ok ? null : "ORACLE_MISMATCH",
  };
}

export class CommercialProgressionService {
  readonly storePath: string;
  private readonly signingSecret: string | null;
  private readonly now: () => number;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(options: ProgressionServiceOptions) {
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
      throw new ProgressionError(
        "SIGNING_NOT_CONFIGURED",
        "Commercial progression signing secret is not configured; service is fail-closed."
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
      engagements: [],
      approvals: [],
      attestations: [],
      idempotency: [],
      auditEntries: [],
      updatedAt: new Date(0).toISOString(),
    };
  }

  private storePayload(store: MutableStore) {
    const chain = verifyProgressionAuditChain(store.auditEntries);
    return {
      schema: PROGRESSION_STORE_SCHEMA,
      contract: COMMERCIAL_PROGRESSION_CONTRACT,
      epoch: store.epoch,
      engagements: store.engagements,
      approvals: store.approvals,
      attestations: store.attestations,
      idempotency: store.idempotency,
      auditEntries: store.auditEntries,
      auditHeadSha256: chain.headSha256,
      updatedAt: store.updatedAt,
    } as const;
  }

  private tamper(message: string, detail: Record<string, string | number | boolean | null> = {}): ProgressionError {
    return new ProgressionError("PERSISTENCE_COMMITTED_TAMPER", message, detail);
  }

  private loadStore(): MutableStore {
    const secret = this.secret();
    if (!fs.existsSync(this.storePath)) return this.emptyStore();
    let parsed: unknown;
    try {
      parsed = JSON.parse(fs.readFileSync(this.storePath, "utf8"));
    } catch {
      throw this.tamper("Commercial progression store is unreadable or corrupted.");
    }
    if (!isPlainObject(parsed) || parsed.schema !== PROGRESSION_STORE_SCHEMA) {
      throw this.tamper("Commercial progression store schema mismatch.");
    }
    const file = parsed as unknown as ProgressionStoreFile;
    if (!verifyStoreFileSeal(file)) {
      throw this.tamper("Commercial progression store failed SHA-256 integrity verification.");
    }
    for (const e of file.engagements) {
      if (!verifyEngagementSeal(e)) throw this.tamper("Committed engagement failed seal verification.", { engagementId: e.engagementId });
      if (e.workbenchExecutionProof && !verifyWorkbenchProofSeal(secret, e.workbenchExecutionProof)) {
        throw this.tamper("Committed Workbench B proof failed signature verification.", { engagementId: e.engagementId });
      }
      if (e.virtualSiliconAdvisory) {
        const vs = e.virtualSiliconAdvisory;
        if (
          !verifyVirtualSiliconEvidenceSeal(vs) ||
          vs.substrate !== "SIMULATION_ONLY" ||
          vs.evidenceOnly !== true ||
          (vs.attachedAtStage !== "PROOF_EVIDENCE" && vs.attachedAtStage !== "ACCEPTANCE_REVIEW")
        ) {
          throw this.tamper("Committed Virtual Silicon evidence violates the evidence-only boundary.", { engagementId: e.engagementId });
        }
      }
      if (e.acceptanceRecord && !verifyAcceptanceRecordSeal(e.acceptanceRecord)) {
        throw this.tamper("Committed acceptance record failed seal verification.", { engagementId: e.engagementId });
      }
      for (const a of e.humanCommitmentApprovals) {
        if (!verifyCommitmentApprovalSeal(secret, a)) {
          throw this.tamper("Committed human commitment approval failed signature verification.", { engagementId: e.engagementId });
        }
      }
      for (const d of e.commitmentDecisions) {
        if (!verifyCommitmentDecisionSeal(d)) {
          throw this.tamper("Committed commitment decision failed seal verification.", { engagementId: e.engagementId });
        }
      }
      if (!this.historyIsLegal(e)) {
        throw this.tamper("Committed engagement stage history contains an illegal transition.", { engagementId: e.engagementId });
      }
    }
    for (const a of file.approvals) {
      if (!verifyCommitmentApprovalSeal(secret, a)) {
        throw this.tamper("Recorded human commitment approval failed signature verification.", { approvalId: a.approvalId });
      }
    }
    for (const a of file.attestations) {
      if (!verifyExternalAttestationSeal(secret, a)) {
        throw this.tamper("External customer proof attestation failed signature verification.", { attestationId: a.attestationId });
      }
    }
    const chain = verifyProgressionAuditChain(file.auditEntries);
    if (!chain.ok || chain.headSha256 !== file.auditHeadSha256) {
      throw this.tamper("Commercial progression audit chain failed verification: " + chain.reason);
    }
    return {
      epoch: file.epoch,
      engagements: [...file.engagements],
      approvals: [...file.approvals],
      attestations: [...file.attestations],
      idempotency: [...file.idempotency],
      auditEntries: [...file.auditEntries],
      updatedAt: file.updatedAt,
    };
  }

  private historyIsLegal(e: CommercialEngagementRecord): boolean {
    const legal: Readonly<Record<CommercialStage, readonly CommercialStage[]>> = {
      COMMERCIAL_ENTRY: ["WORKSPACE_A_INTAKE"],
      WORKSPACE_A_INTAKE: ["WORKBENCH_B_EXECUTION"],
      WORKBENCH_B_EXECUTION: ["PROOF_EVIDENCE"],
      PROOF_EVIDENCE: ["ACCEPTANCE_REVIEW"],
      ACCEPTANCE_REVIEW: ["PAID_CONVERSION_APPROVAL", "CLOSED_DECLINED"],
      PAID_CONVERSION_APPROVAL: ["WORKSPACE_A_ACTIVE_LOOP"],
      WORKSPACE_A_ACTIVE_LOOP: ["WORKBENCH_B_EXECUTION"],
      CLOSED_DECLINED: [],
    };
    if (e.stageHistory.length === 0 || e.stageHistory[0].from !== null || e.stageHistory[0].to !== "COMMERCIAL_ENTRY") return false;
    for (let i = 1; i < e.stageHistory.length; i += 1) {
      const t = e.stageHistory[i];
      const prev = e.stageHistory[i - 1].to;
      if (t.from !== prev || !legal[prev].includes(t.to)) return false;
    }
    return e.stageHistory[e.stageHistory.length - 1].to === e.stage;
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
      readonly engagementId: string;
      readonly vertical: CommercialVertical | null;
      readonly eventKind: ProgressionAuditEventKind;
      readonly fromStage: CommercialStage | null;
      readonly toStage: CommercialStage | null;
      readonly actorId: string;
      readonly reason: string;
      readonly subjectSha256: string | null;
      readonly costCpuMs: number;
    }
  ): ProgressionAuditEntry {
    const prev =
      store.auditEntries.length > 0 ? store.auditEntries[store.auditEntries.length - 1].entrySha256 : PROGRESSION_AUDIT_GENESIS;
    const sealed = sealAuditEntry({
      schema: PROGRESSION_AUDIT_SCHEMA,
      seq: store.auditEntries.length,
      ...entry,
      recordedAt: this.iso(),
      prevSha256: prev,
    });
    store.auditEntries.push(sealed);
    return sealed;
  }

  private findEngagement(store: MutableStore, tenantId: string, engagementId: string): CommercialEngagementRecord {
    const rec = store.engagements.find((e) => e.tenantId === tenantId && e.engagementId === engagementId);
    if (!rec) {
      const elsewhere = store.engagements.some((e) => e.engagementId === engagementId);
      if (elsewhere) {
        throw new ProgressionError("TENANT_MISMATCH", "Engagement belongs to a different tenant.", { engagementId });
      }
      throw new ProgressionError("ENGAGEMENT_NOT_FOUND", "Engagement not found for this tenant.", { engagementId, tenantId });
    }
    return rec;
  }

  private replaceEngagement(store: MutableStore, next: CommercialEngagementRecordPayload): CommercialEngagementRecord {
    const sealed = sealEngagement(next);
    const idx = store.engagements.findIndex((e) => e.tenantId === next.tenantId && e.engagementId === next.engagementId);
    if (idx < 0) store.engagements.push(sealed);
    else store.engagements[idx] = sealed;
    return sealed;
  }

  private payloadOf(rec: CommercialEngagementRecord): CommercialEngagementRecordPayload {
    const { recordSha256, ...payload } = rec;
    void recordSha256;
    return payload;
  }

  private transition(
    history: readonly StageTransition[],
    from: CommercialStage | null,
    to: CommercialStage,
    actorId: string,
    reason: string
  ): StageTransition[] {
    return [...history, { from, to, at: this.iso(), actorId, reason }];
  }

  private checkVertical(rec: CommercialEngagementRecord, vertical: unknown): void {
    if (vertical === undefined || vertical === null || vertical === "") return;
    if (!isCommercialVertical(vertical)) {
      throw new ProgressionError("INVALID_VERTICAL", "Unknown commercial vertical.", {
        vertical: typeof vertical === "string" ? vertical : null,
      });
    }
    if (vertical !== rec.vertical) {
      throw new ProgressionError("VERTICAL_MISMATCH", "Verticals are strictly isolated; request vertical differs from the engagement vertical.", {
        engagementVertical: rec.vertical,
        requestedVertical: vertical,
      });
    }
  }

  /** Records a rejected transition in the audit trail, commits, then throws. */
  private rejectTransition(
    store: MutableStore,
    actor: ProgressionActor,
    rec: CommercialEngagementRecord,
    code: "INVALID_TRANSITION" | "CPU_LIVE_PROOF_REQUIRED" | "VIRTUAL_SILICON_EVIDENCE_REJECTED",
    message: string,
    eventKind: ProgressionAuditEventKind = "TRANSITION_REJECTED"
  ): never {
    this.appendAudit(store, {
      tenantId: rec.tenantId,
      engagementId: rec.engagementId,
      vertical: rec.vertical,
      eventKind,
      fromStage: rec.stage,
      toStage: rec.stage,
      actorId: actor.agentId,
      reason: code + ": " + message,
      subjectSha256: null,
      costCpuMs: 0,
    });
    this.commitStore(store);
    throw new ProgressionError(code, message, { engagementId: rec.engagementId, stage: rec.stage });
  }

  private requireStage(
    store: MutableStore,
    actor: ProgressionActor,
    rec: CommercialEngagementRecord,
    allowed: readonly CommercialStage[],
    action: string
  ): void {
    if (!allowed.includes(rec.stage)) {
      this.rejectTransition(
        store,
        actor,
        rec,
        "INVALID_TRANSITION",
        action + " requires stage " + allowed.join(" or ") + " but engagement is at " + rec.stage + "; stage skipping is rejected."
      );
    }
  }

  private acquisitionGate(store: MutableStore): AcquisitionGateSummary {
    const externalIds = new Set<string>();
    for (const a of store.attestations) {
      const eng = store.engagements.find((e) => e.engagementId === a.engagementId && e.tenantId === a.tenantId);
      if (
        eng &&
        eng.workloadKind === "EXTERNAL_CUSTOMER" &&
        eng.stage === "WORKSPACE_A_ACTIVE_LOOP" &&
        eng.workbenchExecutionProof?.verified === true &&
        eng.workbenchExecutionProof.proofSha256 === a.proofSha256 &&
        a.independentExternalCustomer === true
      ) {
        externalIds.add(a.engagementId);
      }
    }
    const controlledInternalProofs = store.engagements.filter(
      (e) => e.workloadKind === "CONTROLLED_INTERNAL" && e.workbenchExecutionProof?.verified === true
    ).length;
    const verifiedExternalCustomerProofs = externalIds.size;
    const unlocked = verifiedExternalCustomerProofs >= REQUIRED_EXTERNAL_CUSTOMER_PROOFS;
    return deepFreeze({
      gateState: unlocked ? "UNLOCKED" : "LOCKED",
      verifiedExternalCustomerProofs,
      requiredExternalCustomerProofs: REQUIRED_EXTERNAL_CUSTOMER_PROOFS,
      controlledInternalProofs,
      note: unlocked
        ? "Acquisition gate UNLOCKED (" + String(verifiedExternalCustomerProofs) + " of 5)"
        : "Acquisition gate LOCKED (" + String(verifiedExternalCustomerProofs) + " of 5)",
    });
  }

  // -------------------------------------------------------------------------
  // Operations
  // -------------------------------------------------------------------------

  async createEngagement(actor: ProgressionActor, input: CreateEngagementInput): Promise<CreateEngagementResult> {
    return this.withLock(() => {
      const store = this.loadStore();
      const idempotencyKey = str(input.idempotencyKey);
      if (!idempotencyKey) {
        throw new ProgressionError("IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key is required to create an engagement.");
      }
      const requestSha256 = hashOf(input.engagement ?? null);
      const prior = store.idempotency.find(
        (i) => i.tenantId === actor.tenantId && i.operation === "CREATE" && i.idempotencyKey === idempotencyKey
      );
      if (prior) {
        if (prior.requestSha256 !== requestSha256) {
          throw new ProgressionError("IDEMPOTENCY_CONFLICT", "Idempotency-Key was already used with a different engagement request.");
        }
        return {
          engagement: this.findEngagement(store, actor.tenantId, prior.subjectId),
          replayed: true,
          httpStatus: prior.responseStatus,
        };
      }
      if (!isPlainObject(input.engagement)) {
        throw new ProgressionError("INVALID_ENGAGEMENT", "engagement must be a JSON object.");
      }
      const raw = input.engagement;
      const tenantId = str(raw.tenantId);
      if (tenantId && tenantId !== actor.tenantId) {
        throw new ProgressionError("TENANT_MISMATCH", "Engagement tenantId does not match the authenticated tenant.");
      }
      const vertical: CommercialVertical = raw.vertical === undefined || raw.vertical === null ? FRONT_DOOR_VERTICAL : (raw.vertical as CommercialVertical);
      if (!isCommercialVertical(vertical)) {
        throw new ProgressionError("INVALID_VERTICAL", "vertical must be one of COMPUTE_SILICON, PHYSICAL_AI_ROBOTICS, TELEMATICS_GOVERNANCE, MEDICARE.", {
          vertical: typeof raw.vertical === "string" ? raw.vertical : null,
        });
      }
      const workloadKind: WorkloadKind =
        raw.workloadKind === undefined || raw.workloadKind === null ? "CONTROLLED_INTERNAL" : (raw.workloadKind as WorkloadKind);
      if (!isWorkloadKind(workloadKind)) {
        throw new ProgressionError("INVALID_ENGAGEMENT", "workloadKind must be CONTROLLED_INTERNAL or EXTERNAL_CUSTOMER.");
      }
      if (raw.substrateClaim !== undefined && raw.substrateClaim !== "CPU_LIVE") {
        throw new ProgressionError("UNSUPPORTED_SUBSTRATE", "Only CPU_LIVE engagements may enter the customer pipeline; SIMULATION_ONLY evidence attaches later as evidenceOnly.", {
          substrateClaim: typeof raw.substrateClaim === "string" ? raw.substrateClaim : null,
        });
      }
      if (raw.stage !== undefined && raw.stage !== "COMMERCIAL_ENTRY") {
        throw new ProgressionError("INVALID_TRANSITION", "Engagements always enter at COMMERCIAL_ENTRY; a caller-declared stage is rejected.");
      }
      const opportunityId = raw.opportunityId === undefined || raw.opportunityId === null ? null : str(raw.opportunityId);
      if (opportunityId !== null && !ID_RE.test(opportunityId)) {
        throw new ProgressionError("INVALID_ENGAGEMENT", "opportunityId must be a valid identifier.");
      }
      const engagementId =
        raw.engagementId === undefined || raw.engagementId === null
          ? "eng-" + hashOf({ tenantId: actor.tenantId, vertical, key: idempotencyKey, requestSha256 }).slice(0, 20)
          : str(raw.engagementId);
      if (!ID_RE.test(engagementId)) throw new ProgressionError("INVALID_ENGAGEMENT", "engagementId must be a valid identifier.");
      if (store.engagements.some((e) => e.engagementId === engagementId)) {
        throw new ProgressionError("ENGAGEMENT_EXISTS", "An engagement with this engagementId already exists.", { engagementId });
      }
      const at = this.iso();
      const engagement = this.replaceEngagement(store, {
        schema: ENGAGEMENT_RECORD_SCHEMA,
        contract: COMMERCIAL_PROGRESSION_CONTRACT,
        engagementId,
        tenantId: actor.tenantId,
        vertical,
        workloadKind,
        stage: "COMMERCIAL_ENTRY",
        opportunityId,
        declaredComputeScope: null,
        workbenchExecutionProof: null,
        virtualSiliconAdvisory: null,
        acceptanceRecord: null,
        humanCommitmentApprovals: [],
        commitmentDecisions: [],
        recursiveOptimizationCycles: 0,
        stageHistory: [{ from: null, to: "COMMERCIAL_ENTRY", at, actorId: actor.agentId, reason: "Engagement entered at the commercial front door." }],
        createdAt: at,
        updatedAt: at,
      });
      store.idempotency.push({
        tenantId: actor.tenantId,
        operation: "CREATE",
        idempotencyKey,
        requestSha256,
        subjectId: engagementId,
        responseStatus: 201,
      });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        engagementId,
        vertical,
        eventKind: "ENGAGEMENT_CREATED",
        fromStage: null,
        toStage: "COMMERCIAL_ENTRY",
        actorId: actor.agentId,
        reason: "Engagement created (" + workloadKind + ", vertical " + vertical + ").",
        subjectSha256: engagement.recordSha256,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return { engagement, replayed: false, httpStatus: 201 };
    });
  }

  async advanceToWorkspaceA(actor: ProgressionActor, input: AdvanceWorkspaceAInput): Promise<CommercialEngagementRecord> {
    return this.withLock(() => {
      const store = this.loadStore();
      const rec = this.findEngagement(store, actor.tenantId, input.engagementId);
      this.checkVertical(rec, input.vertical);
      this.requireStage(store, actor, rec, ["COMMERCIAL_ENTRY"], "advanceToWorkspaceA");
      const familyId = input.familyId === undefined || input.familyId === null ? "int-sort" : input.familyId;
      if (!isCpuFamilyId(familyId)) {
        throw new ProgressionError("UNSUPPORTED_FAMILY", "familyId must be one of the five CPU_LIVE families.");
      }
      const size = input.size === undefined || input.size === null ? defaultSizeFor(familyId) : Number(input.size);
      const seed = input.seed === undefined || input.seed === null ? 1001 : Number(input.seed);
      const repeats = input.repeats === undefined || input.repeats === null ? 3 : Number(input.repeats);
      if (!Number.isInteger(size) || size < 2 || size > 20000 || !Number.isInteger(seed) || seed < 0 || !Number.isInteger(repeats) || repeats < 1 || repeats > 50) {
        throw new ProgressionError("INVALID_ENGAGEMENT", "size must be an integer in [2, 20000], seed non-negative, repeats in [1, 50].");
      }
      let budget: number | null = null;
      if (input.budgetCeilingCpuMs !== undefined && input.budgetCeilingCpuMs !== null) {
        budget = Number(input.budgetCeilingCpuMs);
        if (!Number.isFinite(budget) || budget <= 0) {
          throw new ProgressionError("INVALID_ENGAGEMENT", "budgetCeilingCpuMs must be a positive number.");
        }
      }
      const scope: DeclaredComputeScope = {
        familyId,
        size,
        seed,
        repeats,
        budgetCeilingCpuMs: budget,
        declaredBy: actor.agentId,
        declaredAt: this.iso(),
      };
      const history = this.transition(rec.stageHistory, rec.stage, "WORKSPACE_A_INTAKE", actor.agentId, "Workspace A intake with declared compute scope.");
      const engagement = this.replaceEngagement(store, {
        ...this.payloadOf(rec),
        stage: "WORKSPACE_A_INTAKE",
        declaredComputeScope: scope,
        stageHistory: history,
        updatedAt: this.iso(),
      });
      this.appendAudit(store, {
        tenantId: rec.tenantId,
        engagementId: rec.engagementId,
        vertical: rec.vertical,
        eventKind: "STAGE_ADVANCED",
        fromStage: rec.stage,
        toStage: "WORKSPACE_A_INTAKE",
        actorId: actor.agentId,
        reason: "Workspace A intake: " + familyId + " size " + String(size) + ", budget ceiling " + (budget === null ? "none" : String(budget) + " CPU ms") + ".",
        subjectSha256: hashOf(scope),
        costCpuMs: 0,
      });
      this.commitStore(store);
      return engagement;
    });
  }

  async executeWorkbenchB(actor: ProgressionActor, input: ExecuteWorkbenchBInput): Promise<ExecuteWorkbenchBResult> {
    return this.withLock(() => {
      const store = this.loadStore();
      const idempotencyKey = str(input.idempotencyKey);
      const requestSha256 = hashOf({ engagementId: input.engagementId, faultMode: input.faultMode ?? "NONE" });
      if (idempotencyKey) {
        const prior = store.idempotency.find(
          (i) => i.tenantId === actor.tenantId && i.operation === "EXECUTE_B" && i.idempotencyKey === idempotencyKey
        );
        if (prior) {
          if (prior.requestSha256 !== requestSha256) {
            throw new ProgressionError("IDEMPOTENCY_CONFLICT", "Idempotency-Key was already used with a different Workbench B request.");
          }
          const eng = this.findEngagement(store, actor.tenantId, prior.subjectId);
          if (!eng.workbenchExecutionProof) throw new ProgressionError("INVALID_TRANSITION", "Replayed execution has no proof.");
          return { engagement: eng, proof: eng.workbenchExecutionProof, replayed: true };
        }
      }
      const rec = this.findEngagement(store, actor.tenantId, input.engagementId);
      this.checkVertical(rec, input.vertical);
      this.requireStage(store, actor, rec, ["WORKSPACE_A_INTAKE", "WORKSPACE_A_ACTIVE_LOOP"], "executeWorkbenchB");
      const scope = rec.declaredComputeScope;
      if (!scope) this.rejectTransition(store, actor, rec, "INVALID_TRANSITION", "No declared compute scope from Workspace A intake.");
      const secret = this.secret();
      const recursive = rec.stage === "WORKSPACE_A_ACTIVE_LOOP";
      const faultMode: ExecutionFaultMode = input.faultMode ?? "NONE";
      const run = runWorkbenchB(scope.familyId, scope.size, scope.seed, "m191-" + rec.engagementId + "-" + String(rec.recursiveOptimizationCycles), scope.repeats, faultMode);
      const budget = scope.budgetCeilingCpuMs;
      const withinBudget = budget === null || run.totalComputeCostCpuMs <= budget;
      const verified = run.verified && withinBudget;
      const proof = signWorkbenchProof(secret, {
        schema: WORKBENCH_PROOF_SCHEMA,
        proofId: "proof-" + hashOf({ engagementId: rec.engagementId, at: this.iso(), n: crypto.randomBytes(4).toString("hex") }).slice(0, 16),
        engagementId: rec.engagementId,
        tenantId: rec.tenantId,
        vertical: rec.vertical,
        executedBy: "workbench-b-cpu-live",
        executionSubstrate: "CPU_LIVE",
        oracle: "m172-independent-reference-oracle",
        coreValueMetric: CORE_VALUE_METRIC,
        ...run,
        verifiedOutcomes: verified ? run.verifiedOutcomes : 0,
        outcomesPerSec: verified ? run.outcomesPerSec : 0,
        bitExact: run.bitExact,
        verified,
        budgetCeilingCpuMs: budget,
        withinBudget,
        failureReason: run.failureReason ?? (withinBudget ? null : "BUDGET_EXCEEDED"),
        unverifiedAdmissions: 0,
        badCharges: 0,
        executedAt: this.iso(),
      });
      let history = this.transition(
        rec.stageHistory,
        rec.stage,
        "WORKBENCH_B_EXECUTION",
        "workbench-b-cpu-live",
        recursive ? "Recursive optimization cycle delegated from Workspace A active loop." : "Delegated to Workbench B for real CPU_LIVE execution."
      );
      if (verified) {
        history = this.transition(history, "WORKBENCH_B_EXECUTION", "PROOF_EVIDENCE", "wb-independent-verification", "Bit-exact CPU_LIVE proof " + proof.proofSha256.slice(0, 12) + " recorded.");
      }
      const engagement = this.replaceEngagement(store, {
        ...this.payloadOf(rec),
        stage: verified ? "PROOF_EVIDENCE" : "WORKBENCH_B_EXECUTION",
        workbenchExecutionProof: proof,
        virtualSiliconAdvisory: null,
        acceptanceRecord: verified ? null : rec.acceptanceRecord,
        recursiveOptimizationCycles: recursive ? rec.recursiveOptimizationCycles + 1 : rec.recursiveOptimizationCycles,
        stageHistory: history,
        updatedAt: this.iso(),
      });
      this.appendAudit(store, {
        tenantId: rec.tenantId,
        engagementId: rec.engagementId,
        vertical: rec.vertical,
        eventKind: "STAGE_ADVANCED",
        fromStage: rec.stage,
        toStage: "WORKBENCH_B_EXECUTION",
        actorId: actor.agentId,
        reason: "Workbench B real CPU_LIVE execution started on " + scope.familyId + ".",
        subjectSha256: null,
        costCpuMs: 0,
      });
      this.appendAudit(store, {
        tenantId: rec.tenantId,
        engagementId: rec.engagementId,
        vertical: rec.vertical,
        eventKind: verified ? "WORKBENCH_B_VERIFIED" : "WORKBENCH_B_REJECTED",
        fromStage: "WORKBENCH_B_EXECUTION",
        toStage: engagement.stage,
        actorId: "wb-independent-verification",
        reason: verified
          ? "Verified " + String(proof.verifiedOutcomes) + " outcomes at " + String(proof.outcomesPerSec) + " outcomes/s (bit-exact)."
          : "Workbench B result not admitted: " + String(proof.failureReason) + ".",
        subjectSha256: proof.proofSha256,
        costCpuMs: proof.totalComputeCostCpuMs,
      });
      if (idempotencyKey) {
        store.idempotency.push({
          tenantId: actor.tenantId,
          operation: "EXECUTE_B",
          idempotencyKey,
          requestSha256,
          subjectId: rec.engagementId,
          responseStatus: 200,
        });
      }
      this.commitStore(store);
      return { engagement, proof, replayed: false };
    });
  }

  async attachVirtualSiliconEvidence(actor: ProgressionActor, input: AttachVirtualSiliconInput): Promise<CommercialEngagementRecord> {
    return this.withLock(() => {
      const store = this.loadStore();
      const rec = this.findEngagement(store, actor.tenantId, input.engagementId);
      if (rec.stage !== "PROOF_EVIDENCE" && rec.stage !== "ACCEPTANCE_REVIEW") {
        this.rejectTransition(
          store,
          actor,
          rec,
          "VIRTUAL_SILICON_EVIDENCE_REJECTED",
          "Virtual Silicon evidence may attach only during PROOF_EVIDENCE or ACCEPTANCE_REVIEW; engagement is at " + rec.stage + ".",
          "VIRTUAL_SILICON_EVIDENCE_REJECTED"
        );
      }
      const proof = rec.workbenchExecutionProof;
      if (!proof || !proof.verified) {
        this.rejectTransition(store, actor, rec, "CPU_LIVE_PROOF_REQUIRED", "Virtual Silicon evidence requires an existing verified CPU_LIVE proof.", "VIRTUAL_SILICON_EVIDENCE_REJECTED");
      }
      const ev = isPlainObject(input.evidence) ? input.evidence : {};
      if (ev.substrate !== "SIMULATION_ONLY" || ev.evidenceOnly !== true) {
        this.rejectTransition(
          store,
          actor,
          rec,
          "VIRTUAL_SILICON_EVIDENCE_REJECTED",
          "Virtual Silicon evidence must declare substrate SIMULATION_ONLY and evidenceOnly: true.",
          "VIRTUAL_SILICON_EVIDENCE_REJECTED"
        );
      }
      if (ev.boundCpuLiveProofSha256 !== undefined && ev.boundCpuLiveProofSha256 !== proof.proofSha256) {
        this.rejectTransition(store, actor, rec, "VIRTUAL_SILICON_EVIDENCE_REJECTED", "Virtual Silicon evidence is bound to a different CPU_LIVE proof.", "VIRTUAL_SILICON_EVIDENCE_REJECTED");
      }
      const vs = sealVirtualSiliconEvidence({
        schema: VIRTUAL_SILICON_EVIDENCE_SCHEMA,
        evidenceId: "vs-" + hashOf({ engagementId: rec.engagementId, at: this.iso() }).slice(0, 16),
        engagementId: rec.engagementId,
        attachedAtStage: rec.stage,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
        sourceRef: str(ev.sourceRef) || "internal://virtual-silicon/advisory",
        advisoryNote: str(ev.advisoryNote) || "SIMULATION_ONLY advisory architectural evidence; never substitutes for CPU_LIVE execution or verification.",
        boundCpuLiveProofSha256: proof.proofSha256,
        substitutesForCpuLiveProof: false,
        substitutesForCustomerAcceptance: false,
        attachedAt: this.iso(),
      });
      const engagement = this.replaceEngagement(store, {
        ...this.payloadOf(rec),
        virtualSiliconAdvisory: vs,
        updatedAt: this.iso(),
      });
      this.appendAudit(store, {
        tenantId: rec.tenantId,
        engagementId: rec.engagementId,
        vertical: rec.vertical,
        eventKind: "VIRTUAL_SILICON_EVIDENCE_ATTACHED",
        fromStage: rec.stage,
        toStage: rec.stage,
        actorId: actor.agentId,
        reason: "Optional SIMULATION_ONLY evidenceOnly Virtual Silicon evidence attached as added evidence.",
        subjectSha256: vs.evidenceSha256,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return engagement;
    });
  }

  async submitForAcceptance(actor: ProgressionActor, input: { readonly engagementId: string; readonly vertical?: unknown }): Promise<CommercialEngagementRecord> {
    return this.withLock(() => {
      const store = this.loadStore();
      const rec = this.findEngagement(store, actor.tenantId, input.engagementId);
      this.checkVertical(rec, input.vertical);
      this.requireStage(store, actor, rec, ["PROOF_EVIDENCE"], "submitForAcceptance");
      const proof = rec.workbenchExecutionProof;
      if (!proof || proof.executionSubstrate !== "CPU_LIVE" || !proof.verified || proof.bitExact !== true || proof.verifiedOutcomes <= 0) {
        this.rejectTransition(store, actor, rec, "CPU_LIVE_PROOF_REQUIRED", "Acceptance submission requires a verified bit-exact CPU_LIVE proof with verified outcomes > 0.");
      }
      const acceptance = sealAcceptanceRecord({
        schema: ACCEPTANCE_RECORD_SCHEMA,
        engagementId: rec.engagementId,
        submittedBy: actor.agentId,
        proofSha256: proof.proofSha256,
        bitExact: true,
        verifiedOutcomes: proof.verifiedOutcomes,
        virtualSiliconEvidenceSha256: rec.virtualSiliconAdvisory ? rec.virtualSiliconAdvisory.evidenceSha256 : null,
        customerAcceptanceDecision: "PENDING_CUSTOMER_DECISION",
        acceptanceCommitmentApprovalId: null,
        submittedAt: this.iso(),
        decidedAt: null,
      });
      const history = this.transition(rec.stageHistory, rec.stage, "ACCEPTANCE_REVIEW", actor.agentId, "Submitted for acceptance review with CPU_LIVE proof " + proof.proofSha256.slice(0, 12) + ".");
      const engagement = this.replaceEngagement(store, {
        ...this.payloadOf(rec),
        stage: "ACCEPTANCE_REVIEW",
        acceptanceRecord: acceptance,
        stageHistory: history,
        updatedAt: this.iso(),
      });
      this.appendAudit(store, {
        tenantId: rec.tenantId,
        engagementId: rec.engagementId,
        vertical: rec.vertical,
        eventKind: "ACCEPTANCE_SUBMITTED",
        fromStage: rec.stage,
        toStage: "ACCEPTANCE_REVIEW",
        actorId: actor.agentId,
        reason: "Acceptance review opened; customer decision pending.",
        subjectSha256: acceptance.acceptanceSha256,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return engagement;
    });
  }

  async recordHumanCommitmentApproval(
    actor: ProgressionActor,
    input: CommitmentApprovalInput
  ): Promise<{ readonly engagement: CommercialEngagementRecord; readonly approval: HumanCommitmentApproval }> {
    return this.withLock(() => {
      const store = this.loadStore();
      const secret = this.secret();
      const rec = this.findEngagement(store, actor.tenantId, input.engagementId);
      const reject = (code: "INVALID_APPROVAL" | "INVALID_TRANSITION", message: string): never => {
        this.appendAudit(store, {
          tenantId: rec.tenantId,
          engagementId: rec.engagementId,
          vertical: rec.vertical,
          eventKind: "COMMITMENT_APPROVAL_REJECTED",
          fromStage: rec.stage,
          toStage: rec.stage,
          actorId: actor.agentId,
          reason: code + ": " + message,
          subjectSha256: null,
          costCpuMs: 0,
        });
        this.commitStore(store);
        throw new ProgressionError(code, message, { engagementId: rec.engagementId });
      };
      if (actor.role !== "ADMIN") reject("INVALID_APPROVAL", "Only an ADMIN principal may record a human commitment approval.");
      if (!str(input.approvedBy)) reject("INVALID_APPROVAL", "approvedBy is required.");
      if (!isCommitmentScope(input.scope)) reject("INVALID_APPROVAL", "scope must be a known commitment scope.");
      const scope = input.scope as CommitmentScope;
      const proof = rec.workbenchExecutionProof;
      if (!proof || !proof.verified) reject("INVALID_TRANSITION", "Commitment approvals require a verified CPU_LIVE proof.");
      const allowedStages: readonly CommercialStage[] =
        scope === "PAID_CONVERSION" || scope === "ACCEPTANCE_COMMITMENT"
          ? ["ACCEPTANCE_REVIEW"]
          : ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW", "WORKSPACE_A_ACTIVE_LOOP"];
      if (!allowedStages.includes(rec.stage)) {
        reject("INVALID_TRANSITION", "Scope " + scope + " approvals require stage " + allowedStages.join(" or ") + "; engagement is at " + rec.stage + ".");
      }
      const dealId = str(input.dealId) || rec.engagementId;
      if (dealId !== rec.engagementId) reject("INVALID_APPROVAL", "dealId must equal the engagementId this approval is bound to.");
      if (input.proofBundleSha256 !== proof!.proofSha256) {
        reject("INVALID_APPROVAL", "proofBundleSha256 does not match the engagement's verified CPU_LIVE proof.");
      }
      const approval = signCommitmentApproval(secret, {
        schema: HUMAN_COMMITMENT_APPROVAL_SCHEMA,
        approvalId: "hca-" + hashOf({ engagementId: rec.engagementId, at: this.iso(), n: crypto.randomBytes(4).toString("hex") }).slice(0, 16),
        tenantId: rec.tenantId,
        engagementId: rec.engagementId,
        dealId,
        proofBundleSha256: proof!.proofSha256,
        scope,
        approvedBy: str(input.approvedBy),
        approvedAt: this.iso(),
      });
      store.approvals.push(approval);
      const engagement = this.replaceEngagement(store, {
        ...this.payloadOf(rec),
        humanCommitmentApprovals: [...rec.humanCommitmentApprovals, approval],
        updatedAt: this.iso(),
      });
      this.appendAudit(store, {
        tenantId: rec.tenantId,
        engagementId: rec.engagementId,
        vertical: rec.vertical,
        eventKind: "COMMITMENT_APPROVAL_RECORDED",
        fromStage: rec.stage,
        toStage: rec.stage,
        actorId: actor.agentId,
        reason: "Human commitment approval recorded by " + approval.approvedBy + " (scope " + scope + "); nothing executed.",
        subjectSha256: hashOf(approval),
        costCpuMs: 0,
      });
      this.commitStore(store);
      return { engagement, approval };
    });
  }

  private resolveApproval(
    store: MutableStore,
    rec: CommercialEngagementRecord,
    input: { readonly approvalId?: string | null; readonly approval?: unknown }
  ): { supplied: boolean; approval: HumanCommitmentApproval | null } {
    if (input.approval !== undefined && input.approval !== null) {
      return { supplied: true, approval: isPlainObject(input.approval) ? (input.approval as unknown as HumanCommitmentApproval) : null };
    }
    if (str(input.approvalId)) {
      return {
        supplied: true,
        approval: store.approvals.find((a) => a.approvalId === str(input.approvalId) && a.tenantId === rec.tenantId) ?? null,
      };
    }
    return { supplied: false, approval: null };
  }

  private approvalIsValid(
    store: MutableStore,
    rec: CommercialEngagementRecord,
    approval: HumanCommitmentApproval | null,
    scope: CommitmentScope
  ): boolean {
    const secret = this.secret();
    if (!approval || approval.schema !== HUMAN_COMMITMENT_APPROVAL_SCHEMA || typeof approval.signature !== "string") return false;
    if (!verifyCommitmentApprovalSeal(secret, approval)) return false;
    const proof = rec.workbenchExecutionProof;
    if (!proof) return false;
    return (
      approval.tenantId === rec.tenantId &&
      approval.engagementId === rec.engagementId &&
      approval.dealId === rec.engagementId &&
      approval.proofBundleSha256 === proof.proofSha256 &&
      approval.scope === scope &&
      store.approvals.some((a) => a.approvalId === approval.approvalId && a.signature === approval.signature)
    );
  }

  private recordDecision(
    store: MutableStore,
    rec: CommercialEngagementRecord,
    scope: CommitmentScope,
    approval: HumanCommitmentApproval | null,
    outcome: CommitmentDecisionOutcome,
    code: CommitmentDecision["code"],
    reason: string
  ): CommitmentDecision {
    return sealCommitmentDecision({
      schema: COMMITMENT_DECISION_SCHEMA,
      decisionId: "cd-" + hashOf({ engagementId: rec.engagementId, at: this.iso(), n: crypto.randomBytes(4).toString("hex") }).slice(0, 16),
      tenantId: rec.tenantId,
      engagementId: rec.engagementId,
      stage: rec.stage,
      scope,
      approvalId: approval && typeof approval.approvalId === "string" ? approval.approvalId : null,
      outcome,
      code,
      authorized: outcome === "AUTHORIZED_RECORDED_NOT_EXECUTED",
      executed: false,
      outboundMessagesSent: 0,
      billingWrites: 0,
      stripeCalls: 0,
      reason,
      decidedAt: this.iso(),
    });
  }

  async requestExternalCommitment(actor: ProgressionActor, input: CommitmentRequestInput): Promise<CommitmentRequestResult> {
    return this.withLock(() => {
      const store = this.loadStore();
      const rec = this.findEngagement(store, actor.tenantId, input.engagementId);
      const scope: CommitmentScope = isCommitmentScope(input.scope) ? input.scope : "EXTERNAL_COMMUNICATION";
      const resolved = this.resolveApproval(store, rec, input);
      let outcome: CommitmentDecisionOutcome;
      let code: CommitmentDecision["code"];
      let reason: string;
      const stageOk =
        rec.stage === "PROOF_EVIDENCE" || rec.stage === "ACCEPTANCE_REVIEW" || rec.stage === "WORKSPACE_A_ACTIVE_LOOP";
      if (!stageOk) {
        outcome = "BLOCKED_INVALID_STAGE";
        code = "INVALID_TRANSITION";
        reason = "External commitments are only considered once verified CPU_LIVE proof exists (PROOF_EVIDENCE or later); engagement is at " + rec.stage + ".";
      } else if (!resolved.supplied) {
        outcome = "BLOCKED_HUMAN_APPROVAL_REQUIRED";
        code = "HUMAN_APPROVAL_REQUIRED";
        reason = "External " + scope + " requires an explicit signed HumanCommitmentApproval.";
      } else if (!this.approvalIsValid(store, rec, resolved.approval, scope)) {
        outcome = "BLOCKED_INVALID_APPROVAL";
        code = "INVALID_APPROVAL";
        reason = "Human commitment approval is missing, forged, unrecorded, or bound to a different engagement, deal, proof or scope.";
      } else {
        outcome = "AUTHORIZED_RECORDED_NOT_EXECUTED";
        code = "AUTHORIZED";
        reason = "Explicit human approval verified; authorization recorded. No outbound communication or billing is executed by this module.";
      }
      const decision = this.recordDecision(store, rec, scope, resolved.approval, outcome, code, reason);
      let acceptanceRecord: AcceptanceRecord | null = rec.acceptanceRecord;
      if (
        decision.authorized &&
        scope === "ACCEPTANCE_COMMITMENT" &&
        acceptanceRecord &&
        rec.stage === "ACCEPTANCE_REVIEW"
      ) {
        const { acceptanceSha256, ...payload } = acceptanceRecord;
        void acceptanceSha256;
        const next: AcceptanceRecordPayload = {
          ...payload,
          customerAcceptanceDecision: "ACCEPTED_WITH_HUMAN_APPROVAL",
          acceptanceCommitmentApprovalId: decision.approvalId,
          decidedAt: this.iso(),
        };
        acceptanceRecord = sealAcceptanceRecord(next);
      }
      const engagement = this.replaceEngagement(store, {
        ...this.payloadOf(rec),
        acceptanceRecord,
        commitmentDecisions: [...rec.commitmentDecisions, decision],
        updatedAt: this.iso(),
      });
      this.appendAudit(store, {
        tenantId: rec.tenantId,
        engagementId: rec.engagementId,
        vertical: rec.vertical,
        eventKind: decision.authorized ? "COMMITMENT_AUTHORIZED_NOT_EXECUTED" : "COMMITMENT_BLOCKED",
        fromStage: rec.stage,
        toStage: rec.stage,
        actorId: actor.agentId,
        reason: outcome + ": " + reason,
        subjectSha256: decision.decisionSha256,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return { engagement, decision };
    });
  }

  async approvePaidConversionAndReturnToWorkspaceA(actor: ProgressionActor, input: PaidConversionInput): Promise<PaidConversionResult> {
    return this.withLock(() => {
      const store = this.loadStore();
      const rec = this.findEngagement(store, actor.tenantId, input.engagementId);
      const resolved = this.resolveApproval(store, rec, input);
      const block = (outcome: CommitmentDecisionOutcome, code: "HUMAN_APPROVAL_REQUIRED" | "INVALID_APPROVAL" | "INVALID_TRANSITION", reason: string): never => {
        const decision = this.recordDecision(store, rec, "PAID_CONVERSION", resolved.approval, outcome, code === "INVALID_TRANSITION" ? "INVALID_TRANSITION" : code, reason);
        this.replaceEngagement(store, {
          ...this.payloadOf(rec),
          commitmentDecisions: [...rec.commitmentDecisions, decision],
          updatedAt: this.iso(),
        });
        this.appendAudit(store, {
          tenantId: rec.tenantId,
          engagementId: rec.engagementId,
          vertical: rec.vertical,
          eventKind: "COMMITMENT_BLOCKED",
          fromStage: rec.stage,
          toStage: rec.stage,
          actorId: actor.agentId,
          reason: outcome + ": " + reason,
          subjectSha256: decision.decisionSha256,
          costCpuMs: 0,
        });
        this.commitStore(store);
        throw new ProgressionError(code, reason, { engagementId: rec.engagementId, stage: rec.stage, outcome });
      };
      if (rec.stage !== "ACCEPTANCE_REVIEW") {
        block("BLOCKED_INVALID_STAGE", "INVALID_TRANSITION", "Paid conversion requires ACCEPTANCE_REVIEW; engagement is at " + rec.stage + ".");
      }
      const proof = rec.workbenchExecutionProof;
      if (!proof || !proof.verified || proof.bitExact !== true || !rec.acceptanceRecord) {
        block("BLOCKED_INVALID_STAGE", "INVALID_TRANSITION", "Paid conversion requires a verified CPU_LIVE proof and an open acceptance record.");
      }
      if (!resolved.supplied) {
        block("BLOCKED_HUMAN_APPROVAL_REQUIRED", "HUMAN_APPROVAL_REQUIRED", "Paid conversion requires an explicit signed HumanCommitmentApproval.");
      }
      if (!this.approvalIsValid(store, rec, resolved.approval, "PAID_CONVERSION")) {
        block("BLOCKED_INVALID_APPROVAL", "INVALID_APPROVAL", "Human commitment approval is missing, forged, unrecorded, or bound to a different engagement, deal, proof or scope.");
      }
      const approval = resolved.approval as HumanCommitmentApproval;
      const decision = this.recordDecision(
        store,
        rec,
        "PAID_CONVERSION",
        approval,
        "AUTHORIZED_RECORDED_NOT_EXECUTED",
        "AUTHORIZED",
        "Paid conversion authorized by " + approval.approvedBy + "; recorded only, no billing write or Stripe call performed."
      );
      let acceptanceRecord = rec.acceptanceRecord;
      if (acceptanceRecord && acceptanceRecord.customerAcceptanceDecision === "PENDING_CUSTOMER_DECISION") {
        const { acceptanceSha256, ...payload } = acceptanceRecord;
        void acceptanceSha256;
        acceptanceRecord = sealAcceptanceRecord({
          ...payload,
          customerAcceptanceDecision: "ACCEPTED_WITH_HUMAN_APPROVAL",
          acceptanceCommitmentApprovalId: approval.approvalId,
          decidedAt: this.iso(),
        });
      }
      let history = this.transition(rec.stageHistory, "ACCEPTANCE_REVIEW", "PAID_CONVERSION_APPROVAL", actor.agentId, "Human-approved paid conversion " + approval.approvalId + " (not billed).");
      history = this.transition(history, "PAID_CONVERSION_APPROVAL", "WORKSPACE_A_ACTIVE_LOOP", "workspace-a", "Returned to Workspace A for recursive optimization.");
      const engagement = this.replaceEngagement(store, {
        ...this.payloadOf(rec),
        stage: "WORKSPACE_A_ACTIVE_LOOP",
        acceptanceRecord,
        commitmentDecisions: [...rec.commitmentDecisions, decision],
        stageHistory: history,
        updatedAt: this.iso(),
      });
      this.appendAudit(store, {
        tenantId: rec.tenantId,
        engagementId: rec.engagementId,
        vertical: rec.vertical,
        eventKind: "PAID_CONVERSION_APPROVED_NOT_BILLED",
        fromStage: "ACCEPTANCE_REVIEW",
        toStage: "PAID_CONVERSION_APPROVAL",
        actorId: actor.agentId,
        reason: decision.reason,
        subjectSha256: decision.decisionSha256,
        costCpuMs: 0,
      });
      this.appendAudit(store, {
        tenantId: rec.tenantId,
        engagementId: rec.engagementId,
        vertical: rec.vertical,
        eventKind: "RETURNED_TO_WORKSPACE_A",
        fromStage: "PAID_CONVERSION_APPROVAL",
        toStage: "WORKSPACE_A_ACTIVE_LOOP",
        actorId: "workspace-a",
        reason: "Loop closed back to Workspace A.",
        subjectSha256: engagement.recordSha256,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return {
        engagement,
        approval,
        stagesTraversed: ["PAID_CONVERSION_APPROVAL", "WORKSPACE_A_ACTIVE_LOOP"],
        acquisitionGate: this.acquisitionGate(store),
      };
    });
  }

  async declineEngagement(actor: ProgressionActor, engagementId: string, reason: string): Promise<CommercialEngagementRecord> {
    return this.withLock(() => {
      const store = this.loadStore();
      const rec = this.findEngagement(store, actor.tenantId, engagementId);
      this.requireStage(store, actor, rec, ["ACCEPTANCE_REVIEW"], "declineEngagement");
      const history = this.transition(rec.stageHistory, rec.stage, "CLOSED_DECLINED", actor.agentId, str(reason) || "Declined at acceptance review.");
      const engagement = this.replaceEngagement(store, {
        ...this.payloadOf(rec),
        stage: "CLOSED_DECLINED",
        stageHistory: history,
        updatedAt: this.iso(),
      });
      this.appendAudit(store, {
        tenantId: rec.tenantId,
        engagementId,
        vertical: rec.vertical,
        eventKind: "ENGAGEMENT_DECLINED",
        fromStage: rec.stage,
        toStage: "CLOSED_DECLINED",
        actorId: actor.agentId,
        reason: str(reason) || "Declined at acceptance review.",
        subjectSha256: engagement.recordSha256,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return engagement;
    });
  }

  async attestExternalCustomerProof(
    actor: ProgressionActor,
    input: ExternalAttestationInput
  ): Promise<{ readonly attestation: ExternalCustomerProofAttestation; readonly acquisitionGate: AcquisitionGateSummary }> {
    return this.withLock(() => {
      const store = this.loadStore();
      const secret = this.secret();
      const rec = this.findEngagement(store, actor.tenantId, input.engagementId);
      if (actor.role !== "ADMIN") throw new ProgressionError("INVALID_APPROVAL", "Only an ADMIN principal may attest an external customer proof.");
      if (rec.workloadKind !== "EXTERNAL_CUSTOMER") {
        throw new ProgressionError("INVALID_TRANSITION", "Controlled internal engagements never count as external customer proofs.");
      }
      if (input.independentExternalCustomer !== true) {
        throw new ProgressionError("INVALID_APPROVAL", "Attestation requires independentExternalCustomer: true.");
      }
      if (!str(input.attestedBy)) throw new ProgressionError("INVALID_APPROVAL", "attestedBy is required.");
      if (rec.stage !== "WORKSPACE_A_ACTIVE_LOOP" || !rec.workbenchExecutionProof?.verified) {
        throw new ProgressionError("INVALID_TRANSITION", "Only engagements that completed human-approved conversion with verified CPU_LIVE proof may be attested.");
      }
      if (input.proofSha256 !== rec.workbenchExecutionProof.proofSha256) {
        throw new ProgressionError("INVALID_APPROVAL", "Attestation proofSha256 does not match the engagement proof.");
      }
      const attestation = signExternalAttestation(secret, {
        attestationId: "att-" + hashOf({ engagementId: rec.engagementId, at: this.iso() }).slice(0, 16),
        tenantId: rec.tenantId,
        engagementId: rec.engagementId,
        vertical: rec.vertical,
        proofSha256: rec.workbenchExecutionProof.proofSha256,
        attestedBy: str(input.attestedBy),
        independentExternalCustomer: true,
        attestedAt: this.iso(),
      });
      store.attestations.push(attestation);
      this.appendAudit(store, {
        tenantId: rec.tenantId,
        engagementId: rec.engagementId,
        vertical: rec.vertical,
        eventKind: "EXTERNAL_CUSTOMER_PROOF_ATTESTED",
        fromStage: rec.stage,
        toStage: rec.stage,
        actorId: actor.agentId,
        reason: "External customer proof attested by " + attestation.attestedBy + ".",
        subjectSha256: hashOf(attestation),
        costCpuMs: 0,
      });
      this.commitStore(store);
      return { attestation, acquisitionGate: this.acquisitionGate(store) };
    });
  }

  async listTenantEngagements(tenantId: string, vertical?: CommercialVertical): Promise<readonly CommercialEngagementRecord[]> {
    return this.withLock(() => {
      const store = this.loadStore();
      return store.engagements.filter((e) => e.tenantId === tenantId && (vertical === undefined || e.vertical === vertical));
    });
  }

  async getEngagement(tenantId: string, engagementId: string): Promise<CommercialEngagementRecord> {
    return this.withLock(() => this.findEngagement(this.loadStore(), tenantId, engagementId));
  }

  async getAcquisitionGate(): Promise<AcquisitionGateSummary> {
    return this.withLock(() => this.acquisitionGate(this.loadStore()));
  }

  async listAudit(tenantId?: string): Promise<readonly ProgressionAuditEntry[]> {
    return this.withLock(() => {
      const store = this.loadStore();
      return tenantId ? store.auditEntries.filter((a) => a.tenantId === tenantId) : store.auditEntries;
    });
  }

  async verifyIntegrity(): Promise<IntegrityReport> {
    return this.withLock(() => {
      const store = this.loadStore();
      const chain = verifyProgressionAuditChain(store.auditEntries);
      const storeSha256 = fs.existsSync(this.storePath)
        ? (JSON.parse(fs.readFileSync(this.storePath, "utf8")) as ProgressionStoreFile).storeSha256
        : hashOf(sealStoreFile(this.storePayload(store)));
      return {
        ok: true,
        epoch: store.epoch,
        storeSha256,
        auditEntryCount: store.auditEntries.length,
        auditHeadSha256: chain.headSha256,
        engagementCount: store.engagements.length,
      };
    });
  }

  async exportEvidenceBundle(): Promise<ProgressionEvidenceBundle> {
    return this.withLock(() => {
      const store = this.loadStore();
      const chain = verifyProgressionAuditChain(store.auditEntries);
      const storeSha256 = fs.existsSync(this.storePath)
        ? (JSON.parse(fs.readFileSync(this.storePath, "utf8")) as ProgressionStoreFile).storeSha256
        : hashOf(sealStoreFile(this.storePayload(store)));
      const countsByStage = emptyStageCounts();
      const countsByVertical = emptyVerticalCounts();
      let outcomes = 0;
      let cost = 0;
      let vsCount = 0;
      for (const e of store.engagements) {
        countsByStage[e.stage] += 1;
        countsByVertical[e.vertical] += 1;
        if (e.workbenchExecutionProof?.verified) {
          outcomes += e.workbenchExecutionProof.verifiedOutcomes;
          cost += e.workbenchExecutionProof.totalComputeCostCpuMs;
        }
        if (e.virtualSiliconAdvisory) vsCount += 1;
      }
      const payload = {
        schema: PROGRESSION_EVIDENCE_SCHEMA,
        contract: COMMERCIAL_PROGRESSION_CONTRACT,
        boundaryStrip: BOUNDARY_STRIP,
        truthBoundaries: TRUTH_BOUNDARIES,
        externalInteractionPolicy: EXTERNAL_INTERACTION_POLICY,
        acquisitionGate: this.acquisitionGate(store),
        coreValueMetric: CORE_VALUE_METRIC,
        pipelineStages: CUSTOMER_PIPELINE_STAGES,
        epoch: store.epoch,
        storeSha256,
        auditEntryCount: store.auditEntries.length,
        auditHeadSha256: chain.headSha256,
        integrityVerified: chain.ok,
        engagementCount: store.engagements.length,
        countsByStage,
        countsByVertical,
        verifiedUsefulOutcomes: outcomes,
        totalComputeCostCpuMs: round3(cost),
        reconciledOutcomesPerSec: outcomesPerSecond(outcomes, cost),
        virtualSiliconEvidenceAttachments: vsCount,
        unverifiedAdmissions: 0 as const,
        badCharges: 0 as const,
        outboundMessagesSent: 0 as const,
        billingWrites: 0 as const,
        stripeCalls: 0 as const,
        engagements: store.engagements,
        honestScopeLimits: COMMERCIAL_HONEST_SCOPE_LIMITS,
      };
      return deepFreeze({ ...payload, bundleSha256: hashOf(payload) });
    });
  }
}
