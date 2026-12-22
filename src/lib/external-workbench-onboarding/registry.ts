/**
 * M189 - ExternalWorkbenchOnboardingService & atomic persisted store
 * (aethel.external-workbench-onboarding/1).
 *
 *   registerCandidate                  -> REGISTERED
 *   runSandboxValidation               -> SANDBOX_VALIDATING -> SANDBOX_PASSED | SANDBOX_FAILED
 *   requestExternalCommitmentApproval  -> AWAITING_HUMAN_APPROVAL
 *   recordHumanApproval                -> explicit human approval record (approver ID, reason, scope hash)
 *   decideAdmission                    -> Workspace A: ADMITTED_ACTIVE only with SANDBOX_PASSED +
 *                                         valid human approval bound to manifestSha256 + tenant + unrevoked
 *   suspendWorkbench / revokeWorkbench -> fail-closed; REVOKED is terminal
 *   verifyIntegrity / exportEvidenceBundle
 *
 * External communication / commitment stay fail closed unless a valid human approval record
 * for that exact scope exists; even then nothing outbound is executed by this module.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  ADMISSION_DECISION_SCHEMA,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  EXTERNAL_INTERACTION_POLICY,
  EXTERNAL_WORKBENCH_MANIFEST_SCHEMA,
  EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT,
  HUMAN_APPROVAL_SCHEMA,
  ONBOARDING_AUDIT_GENESIS,
  ONBOARDING_AUDIT_SCHEMA,
  ONBOARDING_EVIDENCE_SCHEMA,
  ONBOARDING_HONEST_SCOPE_LIMITS,
  ONBOARDING_STORE_SCHEMA,
  TRUTH_BOUNDARIES,
  OnboardingError,
  computeApprovalScopeHash,
  computeManifestSha256,
  deepFreeze,
  emptyStateCounts,
  hashOf,
  isApprovalScope,
  isCandidateProfile,
  isCpuFamilyId,
  round3,
  round6,
  sealAdmissionDecision,
  sealAuditEntry,
  sealRecord,
  sealStoreFile,
  signHumanApproval,
  verifyAdmissionDecisionSeal,
  verifyHumanApprovalSeal,
  verifyManifestSeal,
  verifyOnboardingAuditChain,
  verifyRecordSeal,
  verifySandboxReportSeal,
  verifyStoreFileSeal,
  type AdmissionDecisionOutcome,
  type CpuFamilyId,
  type DeclaredSubstrateClass,
  type ExternalOnboardingState,
  type ExternalWorkbenchManifest,
  type ExternalWorkbenchManifestPayload,
  type ExternalWorkbenchRecord,
  type ExternalWorkbenchRecordPayload,
  type HumanApprovalRecord,
  type HumanApprovalScope,
  type IdempotencyRecord,
  type OnboardingAuditEntry,
  type OnboardingEvidenceBundle,
  type OnboardingStateCounts,
  type OnboardingStoreFile,
  type SandboxCandidateProfile,
  type SandboxValidationReport,
  type WorkspaceAdmissionDecision,
} from "./contract";
import { AgentBIsolatedSandbox } from "./sandbox";

export interface OnboardingActor {
  readonly agentId: string;
  readonly tenantId: string;
  readonly role: string;
}

export interface RegisterCandidateInput {
  readonly manifest: unknown;
  readonly idempotencyKey: string;
}

export interface RegisterCandidateResult {
  readonly record: ExternalWorkbenchRecord;
  readonly replayed: boolean;
  readonly httpStatus: number;
}

export interface HumanApprovalInput {
  readonly workbenchId: string;
  readonly approvedBy: string;
  readonly reason: string;
  readonly scope: HumanApprovalScope;
  readonly manifestSha256: string;
}

export interface ExternalInteractionAuthorization {
  readonly authorized: boolean;
  readonly executed: false;
  readonly approvalId: string;
  readonly scope: HumanApprovalScope;
  readonly scopeHash: string;
  readonly note: string;
}

interface MutableStore {
  epoch: number;
  records: ExternalWorkbenchRecord[];
  approvals: HumanApprovalRecord[];
  decisions: WorkspaceAdmissionDecision[];
  idempotency: IdempotencyRecord[];
  auditEntries: OnboardingAuditEntry[];
  updatedAt: string;
}

export interface OnboardingServiceOptions {
  readonly storePath: string;
  readonly signingSecret: string | null;
  readonly sandboxWallTimeoutMs?: number;
  readonly repoRoot?: string;
  readonly now?: () => number;
}

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{1,127}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

export class ExternalWorkbenchOnboardingService {
  readonly storePath: string;
  private readonly signingSecret: string | null;
  private readonly sandbox: AgentBIsolatedSandbox | null;
  private readonly now: () => number;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(options: OnboardingServiceOptions) {
    this.storePath = options.storePath;
    this.signingSecret =
      options.signingSecret && options.signingSecret.trim().length >= 16 ? options.signingSecret : null;
    this.now = options.now ?? (() => Date.now());
    this.sandbox = this.signingSecret
      ? new AgentBIsolatedSandbox({
          signingSecret: this.signingSecret,
          wallTimeoutMs: options.sandboxWallTimeoutMs,
          repoRoot: options.repoRoot,
          now: this.now,
        })
      : null;
  }

  isSigningConfigured(): boolean {
    return this.signingSecret !== null;
  }

  private secret(): string {
    if (!this.signingSecret) {
      throw new OnboardingError(
        "SIGNING_NOT_CONFIGURED",
        "Onboarding signing secret is not configured; service is fail-closed."
      );
    }
    return this.signingSecret;
  }

  private iso(): string {
    return new Date(this.now()).toISOString();
  }

  /** Serialize read-modify-write cycles within this process. */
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
      records: [],
      approvals: [],
      decisions: [],
      idempotency: [],
      auditEntries: [],
      updatedAt: new Date(0).toISOString(),
    };
  }

  private loadStore(): { store: MutableStore; storeSha256: string } {
    this.secret();
    if (!fs.existsSync(this.storePath)) {
      const empty = this.emptyStore();
      return { store: empty, storeSha256: this.sealOf(empty) };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(fs.readFileSync(this.storePath, "utf8"));
    } catch {
      throw new OnboardingError("PERSISTENCE_COMMITTED_TAMPER", "Onboarding store is unreadable or corrupted.");
    }
    if (!isPlainObject(parsed) || parsed.schema !== ONBOARDING_STORE_SCHEMA) {
      throw new OnboardingError("PERSISTENCE_COMMITTED_TAMPER", "Onboarding store schema mismatch.");
    }
    const file = parsed as unknown as OnboardingStoreFile;
    if (!verifyStoreFileSeal(file)) {
      throw new OnboardingError("PERSISTENCE_COMMITTED_TAMPER", "Onboarding store failed SHA-256 integrity verification.");
    }
    const secret = this.secret();
    for (const rec of file.records) {
      if (!verifyRecordSeal(rec) || !verifyManifestSeal(secret, rec.manifest).ok) {
        throw new OnboardingError("PERSISTENCE_COMMITTED_TAMPER", "Committed external Workbench record failed seal verification.", {
          workbenchId: rec.workbenchId,
        });
      }
      if (rec.sandboxReport && !verifySandboxReportSeal(secret, rec.sandboxReport)) {
        throw new OnboardingError("PERSISTENCE_COMMITTED_TAMPER", "Committed sandbox report failed signature verification.", {
          workbenchId: rec.workbenchId,
        });
      }
    }
    for (const ap of file.approvals) {
      if (!verifyHumanApprovalSeal(secret, ap)) {
        throw new OnboardingError("PERSISTENCE_COMMITTED_TAMPER", "Committed human approval failed signature verification.", {
          approvalId: ap.approvalId,
        });
      }
    }
    for (const d of file.decisions) {
      if (!verifyAdmissionDecisionSeal(d)) {
        throw new OnboardingError("PERSISTENCE_COMMITTED_TAMPER", "Committed admission decision failed seal verification.", {
          decisionId: d.decisionId,
        });
      }
    }
    const chain = verifyOnboardingAuditChain(file.auditEntries);
    if (!chain.ok || chain.headSha256 !== file.auditHeadSha256) {
      throw new OnboardingError("PERSISTENCE_COMMITTED_TAMPER", "Onboarding audit chain failed verification: " + chain.reason);
    }
    return {
      store: {
        epoch: file.epoch,
        records: [...file.records],
        approvals: [...file.approvals],
        decisions: [...file.decisions],
        idempotency: [...file.idempotency],
        auditEntries: [...file.auditEntries],
        updatedAt: file.updatedAt,
      },
      storeSha256: file.storeSha256,
    };
  }

  private sealOf(store: MutableStore): string {
    const chain = verifyOnboardingAuditChain(store.auditEntries);
    return sealStoreFile({
      schema: ONBOARDING_STORE_SCHEMA,
      contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT,
      epoch: store.epoch,
      records: store.records,
      approvals: store.approvals,
      decisions: store.decisions,
      idempotency: store.idempotency,
      auditEntries: store.auditEntries,
      auditHeadSha256: chain.headSha256,
      updatedAt: store.updatedAt,
    }).storeSha256;
  }

  private commitStore(store: MutableStore): string {
    store.epoch += 1;
    store.updatedAt = this.iso();
    const chain = verifyOnboardingAuditChain(store.auditEntries);
    const file = sealStoreFile({
      schema: ONBOARDING_STORE_SCHEMA,
      contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT,
      epoch: store.epoch,
      records: store.records,
      approvals: store.approvals,
      decisions: store.decisions,
      idempotency: store.idempotency,
      auditEntries: store.auditEntries,
      auditHeadSha256: chain.headSha256,
      updatedAt: store.updatedAt,
    });
    atomicWriteJson(this.storePath, file);
    return file.storeSha256;
  }

  private appendAudit(
    store: MutableStore,
    entry: Omit<OnboardingAuditEntry, "schema" | "seq" | "prevSha256" | "entrySha256" | "recordedAt">
  ): OnboardingAuditEntry {
    const prev = store.auditEntries.length > 0 ? store.auditEntries[store.auditEntries.length - 1].entrySha256 : ONBOARDING_AUDIT_GENESIS;
    const sealed = sealAuditEntry({
      schema: ONBOARDING_AUDIT_SCHEMA,
      seq: store.auditEntries.length,
      ...entry,
      recordedAt: this.iso(),
      prevSha256: prev,
    });
    store.auditEntries.push(sealed);
    return sealed;
  }

  private findRecord(store: MutableStore, tenantId: string, workbenchId: string): ExternalWorkbenchRecord {
    const rec = store.records.find((r) => r.tenantId === tenantId && r.workbenchId === workbenchId);
    if (!rec) {
      throw new OnboardingError("WORKBENCH_NOT_FOUND", "External Workbench not found for this tenant.", { workbenchId, tenantId });
    }
    return rec;
  }

  private replaceRecord(store: MutableStore, next: ExternalWorkbenchRecordPayload): ExternalWorkbenchRecord {
    const sealed = sealRecord(next);
    const idx = store.records.findIndex((r) => r.tenantId === next.tenantId && r.workbenchId === next.workbenchId);
    if (idx < 0) store.records.push(sealed);
    else store.records[idx] = sealed;
    return sealed;
  }

  private payloadOf(rec: ExternalWorkbenchRecord): ExternalWorkbenchRecordPayload {
    const { recordSha256, ...payload } = rec;
    void recordSha256;
    return payload;
  }

  // -------------------------------------------------------------------------
  // Registration
  // -------------------------------------------------------------------------

  private validateManifestShape(raw: unknown, actorTenantId: string): ExternalWorkbenchManifest {
    if (!isPlainObject(raw)) {
      throw new OnboardingError("INVALID_MANIFEST", "Manifest must be a JSON object.");
    }
    if (raw.schema !== EXTERNAL_WORKBENCH_MANIFEST_SCHEMA) {
      throw new OnboardingError("INVALID_MANIFEST", "Manifest schema must be " + EXTERNAL_WORKBENCH_MANIFEST_SCHEMA + ".");
    }
    for (const key of ["workbenchId", "providerOrg", "tenantId"] as const) {
      if (typeof raw[key] !== "string" || !ID_RE.test(raw[key] as string)) {
        throw new OnboardingError("INVALID_MANIFEST", "Manifest field " + key + " must be a valid identifier.");
      }
    }
    if (raw.tenantId !== actorTenantId) {
      throw new OnboardingError("TENANT_MISMATCH", "Manifest tenantId does not match the authenticated tenant.", {
        manifestTenantId: String(raw.tenantId),
      });
    }
    const substrate = raw.declaredSubstrateClass;
    if (substrate !== "CPU_LIVE" && substrate !== "SIMULATION_ONLY") {
      throw new OnboardingError(
        "UNSUPPORTED_SUBSTRATE",
        "Declared substrate " + String(substrate) + " is not supported; only CPU_LIVE or SIMULATION_ONLY may be declared.",
        { declaredSubstrateClass: typeof substrate === "string" ? substrate : null }
      );
    }
    if (
      !Array.isArray(raw.supportedFamilies) ||
      raw.supportedFamilies.length === 0 ||
      !raw.supportedFamilies.every(isCpuFamilyId)
    ) {
      throw new OnboardingError("INVALID_MANIFEST", "supportedFamilies must be a non-empty array of supported CPU families.");
    }
    if (typeof raw.evidenceOnly !== "boolean") {
      throw new OnboardingError("INVALID_MANIFEST", "evidenceOnly must be a boolean.");
    }
    if (substrate === "SIMULATION_ONLY" && raw.evidenceOnly !== true) {
      throw new OnboardingError("EVIDENCE_ONLY_REQUIRED", "SIMULATION_ONLY external Workbenches must declare evidenceOnly: true.");
    }
    if (!isCandidateProfile(raw.candidateProfile)) {
      throw new OnboardingError("INVALID_MANIFEST", "candidateProfile is missing or unknown.");
    }
    const limits = raw.resourceLimits;
    if (!isPlainObject(limits)) {
      throw new OnboardingError("INVALID_MANIFEST", "resourceLimits must be an object.");
    }
    if (limits.networkEgress !== "DENIED") {
      throw new OnboardingError("EGRESS_NOT_DENIED", "resourceLimits.networkEgress must be \"DENIED\" for external onboarding.");
    }
    if (typeof limits.maxCpuMs !== "number" || !Number.isFinite(limits.maxCpuMs) || limits.maxCpuMs <= 0) {
      throw new OnboardingError("INVALID_MANIFEST", "resourceLimits.maxCpuMs must be a positive number.");
    }
    if (typeof limits.maxMemoryMb !== "number" || !Number.isFinite(limits.maxMemoryMb) || limits.maxMemoryMb <= 0) {
      throw new OnboardingError("INVALID_MANIFEST", "resourceLimits.maxMemoryMb must be a positive number.");
    }
    if (typeof raw.manifestSha256 !== "string" || typeof raw.signature !== "string") {
      throw new OnboardingError("INVALID_MANIFEST_SIGNATURE", "Manifest must carry manifestSha256 and an HMAC-SHA256 signature.");
    }
    const payload: ExternalWorkbenchManifestPayload = {
      schema: EXTERNAL_WORKBENCH_MANIFEST_SCHEMA,
      workbenchId: raw.workbenchId as string,
      providerOrg: raw.providerOrg as string,
      tenantId: raw.tenantId as string,
      declaredSubstrateClass: substrate as DeclaredSubstrateClass,
      supportedFamilies: Object.freeze(Array.from(new Set(raw.supportedFamilies as CpuFamilyId[]))),
      evidenceOnly: raw.evidenceOnly,
      candidateProfile: raw.candidateProfile as SandboxCandidateProfile,
      resourceLimits: {
        maxCpuMs: limits.maxCpuMs,
        maxMemoryMb: limits.maxMemoryMb,
        networkEgress: "DENIED",
      },
    };
    const manifest: ExternalWorkbenchManifest = {
      ...payload,
      manifestSha256: raw.manifestSha256,
      signature: raw.signature,
    };
    if (computeManifestSha256(payload) !== manifest.manifestSha256) {
      throw new OnboardingError("INVALID_MANIFEST_SIGNATURE", "manifestSha256 does not match the canonical manifest payload.");
    }
    const seal = verifyManifestSeal(this.secret(), manifest);
    if (!seal.ok) {
      throw new OnboardingError("INVALID_MANIFEST_SIGNATURE", "Manifest HMAC-SHA256 signature verification failed.", {
        reason: seal.reason,
      });
    }
    return deepFreeze(manifest);
  }

  async registerCandidate(actor: OnboardingActor, input: RegisterCandidateInput): Promise<RegisterCandidateResult> {
    return this.withLock(() => {
      const store = this.loadStore().store;
      const idempotencyKey = (input.idempotencyKey ?? "").trim();
      if (!idempotencyKey) {
        throw new OnboardingError("IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key is required to register an external Workbench.");
      }
      const requestSha256 = hashOf(input.manifest ?? null);
      const prior = store.idempotency.find(
        (i) => i.tenantId === actor.tenantId && i.operation === "REGISTER" && i.idempotencyKey === idempotencyKey
      );
      if (prior) {
        if (prior.requestSha256 !== requestSha256) {
          throw new OnboardingError("IDEMPOTENCY_CONFLICT", "Idempotency-Key was already used with a different manifest.");
        }
        return { record: this.findRecord(store, actor.tenantId, prior.workbenchId), replayed: true, httpStatus: prior.responseStatus };
      }
      const manifest = this.validateManifestShape(input.manifest, actor.tenantId);
      const existing = store.records.find((r) => r.workbenchId === manifest.workbenchId);
      if (existing) {
        throw new OnboardingError("WORKBENCH_EXISTS", "An external Workbench with this workbenchId is already registered.", {
          workbenchId: manifest.workbenchId,
          sameTenant: existing.tenantId === actor.tenantId,
        });
      }
      const at = this.iso();
      const record = this.replaceRecord(store, {
        tenantId: manifest.tenantId,
        workbenchId: manifest.workbenchId,
        providerOrg: manifest.providerOrg,
        manifest,
        state: "REGISTERED",
        cpuLiveAdmissionEligibility: "PENDING_SANDBOX",
        registeredAt: at,
        updatedAt: at,
        registeredByAgentId: actor.agentId,
        sandboxReport: null,
        approvalIds: [],
        admissionDecision: null,
        admittedAt: null,
        suspendedAt: null,
        revokedAt: null,
        lastReason: "Registered external candidate; sandbox validation pending.",
        delegationsAccepted: 0,
        delegationsRejected: 0,
        committedChargeMs: 0,
        externalCommunicationAllowed: false,
        externalCommitmentAllowed: false,
      });
      store.idempotency.push({
        tenantId: actor.tenantId,
        operation: "REGISTER",
        idempotencyKey,
        requestSha256,
        workbenchId: manifest.workbenchId,
        responseStatus: 201,
      });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        workbenchId: manifest.workbenchId,
        eventKind: "REGISTER",
        fromState: null,
        toState: "REGISTERED",
        actorId: actor.agentId,
        reason: "Manifest schema, HMAC-SHA256 signature, substrate honesty, egress-denied and tenant checks passed.",
        manifestSha256: manifest.manifestSha256,
        subjectSha256: record.recordSha256,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return { record, replayed: false, httpStatus: 201 };
    });
  }

  // -------------------------------------------------------------------------
  // Sandbox validation (Agent B)
  // -------------------------------------------------------------------------

  async runSandboxValidation(
    actor: OnboardingActor,
    workbenchId: string
  ): Promise<{ readonly record: ExternalWorkbenchRecord; readonly report: SandboxValidationReport }> {
    const started = await this.withLock(() => {
      const store = this.loadStore().store;
      const rec = this.findRecord(store, actor.tenantId, workbenchId);
      if (rec.state === "REVOKED") {
        throw new OnboardingError("WORKBENCH_REVOKED", "REVOKED is terminal; sandbox validation is refused.");
      }
      if (rec.state !== "REGISTERED" && rec.state !== "SANDBOX_FAILED") {
        throw new OnboardingError("INVALID_STATE", "Sandbox validation requires state REGISTERED (current: " + rec.state + ").", {
          state: rec.state,
        });
      }
      const next = this.replaceRecord(store, {
        ...this.payloadOf(rec),
        state: "SANDBOX_VALIDATING",
        updatedAt: this.iso(),
        lastReason: "Agent B isolated sandbox validation started.",
      });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        workbenchId,
        eventKind: "SANDBOX_START",
        fromState: rec.state,
        toState: "SANDBOX_VALIDATING",
        actorId: actor.agentId,
        reason: "Agent B isolated sandbox validation started on deterministic CPU_LIVE workloads.",
        manifestSha256: rec.manifest.manifestSha256,
        subjectSha256: next.recordSha256,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return next;
    });

    if (!this.sandbox) this.secret();
    const sandbox = this.sandbox as AgentBIsolatedSandbox;
    const reportId = "sbr_" + crypto.createHash("sha256").update(workbenchId + ":" + started.manifest.manifestSha256 + ":" + String(this.now())).digest("hex").slice(0, 16);
    const report = await sandbox.validate(started.manifest, reportId);

    return this.withLock(() => {
      const store = this.loadStore().store;
      const rec = this.findRecord(store, actor.tenantId, workbenchId);
      if (rec.state === "REVOKED") {
        throw new OnboardingError("WORKBENCH_REVOKED", "Workbench was revoked during sandbox validation; result discarded.");
      }
      const toState: ExternalOnboardingState = report.verdict;
      const next = this.replaceRecord(store, {
        ...this.payloadOf(rec),
        state: toState,
        cpuLiveAdmissionEligibility: report.cpuLiveAdmissionEligibility,
        sandboxReport: report,
        updatedAt: this.iso(),
        lastReason:
          report.verdict === "SANDBOX_PASSED"
            ? "Agent B sandbox passed: bit-exact oracle, deterministic, zero side effects."
            : "Agent B sandbox failed: " + report.failureReasons.join(","),
      });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        workbenchId,
        eventKind: report.verdict,
        fromState: rec.state,
        toState,
        actorId: actor.agentId,
        reason: next.lastReason,
        manifestSha256: rec.manifest.manifestSha256,
        subjectSha256: report.reportSha256,
        costCpuMs: round3(report.totalCandidateCpuMs + report.totalVerifierCpuMs),
      });
      this.commitStore(store);
      return { record: next, report };
    });
  }

  // -------------------------------------------------------------------------
  // Human approval gate
  // -------------------------------------------------------------------------

  async requestExternalCommitmentApproval(
    actor: OnboardingActor,
    workbenchId: string,
    scope: HumanApprovalScope = "EXTERNAL_WORKBENCH_ADMISSION"
  ): Promise<{
    readonly record: ExternalWorkbenchRecord;
    readonly status: "HUMAN_APPROVAL_REQUIRED";
    readonly scope: HumanApprovalScope;
    readonly scopeHash: string;
    readonly manifestSha256: string;
  }> {
    return this.withLock(() => {
      const store = this.loadStore().store;
      const rec = this.findRecord(store, actor.tenantId, workbenchId);
      if (rec.state === "REVOKED") throw new OnboardingError("WORKBENCH_REVOKED", "REVOKED is terminal.");
      if (!isApprovalScope(scope)) throw new OnboardingError("INVALID_MANIFEST", "Unknown approval scope.");
      let next = rec;
      if (scope === "EXTERNAL_WORKBENCH_ADMISSION" && rec.state === "SANDBOX_PASSED") {
        next = this.replaceRecord(store, {
          ...this.payloadOf(rec),
          state: "AWAITING_HUMAN_APPROVAL",
          updatedAt: this.iso(),
          lastReason: "Awaiting explicit human approval for external onboarding admission.",
        });
      }
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        workbenchId,
        eventKind: "APPROVAL_REQUESTED",
        fromState: rec.state,
        toState: next.state,
        actorId: actor.agentId,
        reason: "Explicit human approval requested for scope " + scope + "; fail-closed until recorded.",
        manifestSha256: rec.manifest.manifestSha256,
        subjectSha256: computeApprovalScopeHash({
          scope,
          tenantId: actor.tenantId,
          targetWorkbenchId: workbenchId,
          manifestSha256: rec.manifest.manifestSha256,
        }),
        costCpuMs: 0,
      });
      this.commitStore(store);
      return {
        record: next,
        status: "HUMAN_APPROVAL_REQUIRED" as const,
        scope,
        scopeHash: computeApprovalScopeHash({
          scope,
          tenantId: actor.tenantId,
          targetWorkbenchId: workbenchId,
          manifestSha256: rec.manifest.manifestSha256,
        }),
        manifestSha256: rec.manifest.manifestSha256,
      };
    });
  }

  async recordHumanApproval(
    actor: OnboardingActor,
    input: HumanApprovalInput
  ): Promise<{ readonly record: ExternalWorkbenchRecord; readonly approval: HumanApprovalRecord }> {
    return this.withLock(() => {
      const store = this.loadStore().store;
      const rec = this.findRecord(store, actor.tenantId, input.workbenchId);
      if (rec.state === "REVOKED") throw new OnboardingError("WORKBENCH_REVOKED", "REVOKED is terminal.");
      if (typeof input.approvedBy !== "string" || input.approvedBy.trim().length === 0) {
        throw new OnboardingError("INVALID_APPROVAL", "Human approval requires a non-empty approver ID.");
      }
      if (typeof input.reason !== "string" || input.reason.trim().length === 0) {
        throw new OnboardingError("INVALID_APPROVAL", "Human approval requires a non-empty reason.");
      }
      if (!isApprovalScope(input.scope)) {
        throw new OnboardingError("INVALID_APPROVAL", "Human approval scope is missing or unknown.");
      }
      if (input.manifestSha256 !== rec.manifest.manifestSha256) {
        this.appendAudit(store, {
          tenantId: actor.tenantId,
          workbenchId: input.workbenchId,
          eventKind: "HUMAN_APPROVAL_REJECTED",
          fromState: rec.state,
          toState: rec.state,
          actorId: actor.agentId,
          reason: "Approval manifestSha256 does not match the registered manifest.",
          manifestSha256: rec.manifest.manifestSha256,
          subjectSha256: null,
          costCpuMs: 0,
        });
        this.commitStore(store);
        throw new OnboardingError("INVALID_APPROVAL", "Approval manifestSha256 does not match the registered manifest.");
      }
      const approval = signHumanApproval(this.secret(), {
        schema: HUMAN_APPROVAL_SCHEMA,
        approvalId: "apr_" + crypto.randomBytes(8).toString("hex"),
        approvedBy: input.approvedBy.trim(),
        approvedAt: this.iso(),
        reason: input.reason.trim(),
        scope: input.scope,
        scopeHash: computeApprovalScopeHash({
          scope: input.scope,
          tenantId: actor.tenantId,
          targetWorkbenchId: input.workbenchId,
          manifestSha256: rec.manifest.manifestSha256,
        }),
        tenantId: actor.tenantId,
        targetWorkbenchId: input.workbenchId,
        manifestSha256: rec.manifest.manifestSha256,
      });
      store.approvals.push(approval);
      let nextState = rec.state;
      if (input.scope === "EXTERNAL_WORKBENCH_ADMISSION" && rec.state === "SANDBOX_PASSED") {
        nextState = "AWAITING_HUMAN_APPROVAL";
      }
      const next = this.replaceRecord(store, {
        ...this.payloadOf(rec),
        state: nextState,
        approvalIds: [...rec.approvalIds, approval.approvalId],
        updatedAt: this.iso(),
        lastReason: "Human approval recorded by " + approval.approvedBy + " for scope " + approval.scope + ".",
      });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        workbenchId: input.workbenchId,
        eventKind: "HUMAN_APPROVAL_RECORDED",
        fromState: rec.state,
        toState: nextState,
        actorId: approval.approvedBy,
        reason: approval.reason,
        manifestSha256: rec.manifest.manifestSha256,
        subjectSha256: approval.scopeHash,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return { record: next, approval };
    });
  }

  private validApprovalFor(
    store: MutableStore,
    rec: ExternalWorkbenchRecord,
    scope: HumanApprovalScope,
    approvalId?: string | null
  ): { readonly approval: HumanApprovalRecord | null; readonly problem: "MISSING" | "INVALID" | null } {
    const secret = this.secret();
    const candidates = store.approvals.filter(
      (a) =>
        a.tenantId === rec.tenantId &&
        a.targetWorkbenchId === rec.workbenchId &&
        a.scope === scope &&
        (approvalId ? a.approvalId === approvalId : true)
    );
    if (candidates.length === 0) return { approval: null, problem: "MISSING" };
    for (const a of candidates) {
      const expectedScopeHash = computeApprovalScopeHash({
        scope,
        tenantId: rec.tenantId,
        targetWorkbenchId: rec.workbenchId,
        manifestSha256: rec.manifest.manifestSha256,
      });
      if (
        verifyHumanApprovalSeal(secret, a) &&
        a.manifestSha256 === rec.manifest.manifestSha256 &&
        a.scopeHash === expectedScopeHash &&
        a.approvedBy.trim().length > 0 &&
        a.reason.trim().length > 0
      ) {
        return { approval: a, problem: null };
      }
    }
    return { approval: null, problem: "INVALID" };
  }

  // -------------------------------------------------------------------------
  // Workspace A admission decision
  // -------------------------------------------------------------------------

  async decideAdmission(
    actor: OnboardingActor,
    workbenchId: string,
    approvalId?: string | null
  ): Promise<{ readonly record: ExternalWorkbenchRecord; readonly decision: WorkspaceAdmissionDecision }> {
    return this.withLock(() => {
      const store = this.loadStore().store;
      const rec = this.findRecord(store, actor.tenantId, workbenchId);
      const report = rec.sandboxReport;
      const approvalCheck = this.validApprovalFor(store, rec, "EXTERNAL_WORKBENCH_ADMISSION", approvalId ?? null);

      let outcome: AdmissionDecisionOutcome;
      let reason: string;
      if (rec.state === "REVOKED") {
        outcome = "REJECTED_REVOKED";
        reason = "REVOKED is terminal and cannot be reactivated.";
      } else if (rec.state === "SUSPENDED") {
        outcome = "REJECTED_SUSPENDED";
        reason = "SUSPENDED external Workbench cannot be admitted.";
      } else if (rec.state === "ADMITTED_ACTIVE") {
        outcome = "ADMITTED_ACTIVE";
        reason = "Already ADMITTED_ACTIVE.";
      } else if (rec.state !== "SANDBOX_PASSED" && rec.state !== "AWAITING_HUMAN_APPROVAL") {
        outcome = rec.state === "SANDBOX_FAILED" ? "REJECTED_SANDBOX_NOT_PASSED" : "REJECTED_INVALID_STATE";
        reason = "Admission requires SANDBOX_PASSED (current: " + rec.state + ").";
      } else if (!report || report.verdict !== "SANDBOX_PASSED" || !verifySandboxReportSeal(this.secret(), report)) {
        outcome = "REJECTED_SANDBOX_NOT_PASSED";
        reason = "Agent B sandbox report is missing, failed, or has an invalid signature.";
      } else if (
        rec.manifest.declaredSubstrateClass !== "CPU_LIVE" ||
        report.cpuLiveAdmissionEligibility !== "ELIGIBLE_PENDING_HUMAN_APPROVAL"
      ) {
        outcome = "REJECTED_EVIDENCE_ONLY_SIMULATION";
        reason = "SIMULATION_ONLY external Workbenches are evidenceOnly and never eligible for CPU_LIVE admission.";
      } else if (approvalCheck.problem === "MISSING") {
        outcome = "REJECTED_HUMAN_APPROVAL_REQUIRED";
        reason = "Explicit human approval for EXTERNAL_WORKBENCH_ADMISSION is required.";
      } else if (approvalCheck.problem === "INVALID") {
        outcome = "REJECTED_INVALID_APPROVAL";
        reason = "Human approval record is forged, mismatched to manifestSha256, or bound to another scope.";
      } else {
        outcome = "ADMITTED_ACTIVE";
        reason = "SANDBOX_PASSED, substrate honesty verified, and valid human approval bound to manifestSha256.";
      }

      const substrateHonestyVerified =
        rec.manifest.declaredSubstrateClass === "CPU_LIVE" ||
        (rec.manifest.declaredSubstrateClass === "SIMULATION_ONLY" && rec.manifest.evidenceOnly === true);

      const decision = sealAdmissionDecision({
        schema: ADMISSION_DECISION_SCHEMA,
        decisionId: "dec_" + crypto.randomBytes(8).toString("hex"),
        decidedBy: "workspace-a",
        tenantId: rec.tenantId,
        workbenchId: rec.workbenchId,
        manifestSha256: rec.manifest.manifestSha256,
        sandboxReportSha256: report ? report.reportSha256 : null,
        sandboxVerdict: report ? report.verdict : null,
        substrateHonestyVerified,
        humanApprovalId: approvalCheck.approval ? approvalCheck.approval.approvalId : null,
        humanApprovalValid: approvalCheck.approval !== null,
        outcome,
        reason,
        decidedAt: this.iso(),
      });
      store.decisions.push(decision);

      const admitted = outcome === "ADMITTED_ACTIVE";
      let nextState = rec.state;
      if (admitted) nextState = "ADMITTED_ACTIVE";
      else if (outcome === "REJECTED_HUMAN_APPROVAL_REQUIRED" && rec.state === "SANDBOX_PASSED") nextState = "AWAITING_HUMAN_APPROVAL";
      const next = this.replaceRecord(store, {
        ...this.payloadOf(rec),
        state: nextState,
        admissionDecision: decision,
        admittedAt: admitted ? rec.admittedAt ?? this.iso() : rec.admittedAt,
        updatedAt: this.iso(),
        lastReason: reason,
      });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        workbenchId,
        eventKind: admitted ? "ADMISSION_DECIDED" : "ADMISSION_REJECTED",
        fromState: rec.state,
        toState: nextState,
        actorId: actor.agentId,
        reason: outcome + ": " + reason,
        manifestSha256: rec.manifest.manifestSha256,
        subjectSha256: decision.decisionSha256,
        costCpuMs: 0,
      });
      this.commitStore(store);

      if (!admitted) {
        const code =
          outcome === "REJECTED_HUMAN_APPROVAL_REQUIRED"
            ? "HUMAN_APPROVAL_REQUIRED"
            : outcome === "REJECTED_INVALID_APPROVAL"
              ? "INVALID_APPROVAL"
              : outcome === "REJECTED_REVOKED"
                ? "WORKBENCH_REVOKED"
                : outcome === "REJECTED_EVIDENCE_ONLY_SIMULATION"
                  ? "NOT_CPU_LIVE_ADMISSIBLE"
                  : outcome === "REJECTED_SANDBOX_NOT_PASSED"
                    ? "SANDBOX_NOT_PASSED"
                    : "INVALID_STATE";
        throw Object.assign(new OnboardingError(code, reason, { outcome, decisionId: decision.decisionId }), {
          decision,
        });
      }
      return { record: next, decision };
    });
  }

  // -------------------------------------------------------------------------
  // Delegation & external interaction gates
  // -------------------------------------------------------------------------

  async authorizeDelegation(
    actor: OnboardingActor,
    workbenchId: string
  ): Promise<{ readonly accepted: boolean; readonly state: ExternalOnboardingState; readonly record: ExternalWorkbenchRecord }> {
    return this.withLock(() => {
      const store = this.loadStore().store;
      const rec = this.findRecord(store, actor.tenantId, workbenchId);
      const accepted = rec.state === "ADMITTED_ACTIVE";
      const next = this.replaceRecord(store, {
        ...this.payloadOf(rec),
        delegationsAccepted: rec.delegationsAccepted + (accepted ? 1 : 0),
        delegationsRejected: rec.delegationsRejected + (accepted ? 0 : 1),
        updatedAt: this.iso(),
      });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        workbenchId,
        eventKind: accepted ? "DELEGATION_ACCEPTED" : "DELEGATION_REJECTED",
        fromState: rec.state,
        toState: rec.state,
        actorId: actor.agentId,
        reason: accepted ? "Delegation accepted by ADMITTED_ACTIVE external Workbench." : "Delegation refused: state " + rec.state + ".",
        manifestSha256: rec.manifest.manifestSha256,
        subjectSha256: null,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return { accepted, state: rec.state, record: next };
    });
  }

  async authorizeExternalInteraction(
    actor: OnboardingActor,
    workbenchId: string,
    scope: "EXTERNAL_COMMITMENT" | "EXTERNAL_COMMUNICATION",
    approvalId?: string | null
  ): Promise<ExternalInteractionAuthorization> {
    return this.withLock(() => {
      const store = this.loadStore().store;
      const rec = this.findRecord(store, actor.tenantId, workbenchId);
      const check =
        rec.state === "ADMITTED_ACTIVE"
          ? this.validApprovalFor(store, rec, scope, approvalId ?? null)
          : { approval: null, problem: "MISSING" as const };
      if (!check.approval) {
        this.appendAudit(store, {
          tenantId: actor.tenantId,
          workbenchId,
          eventKind: "EXTERNAL_INTERACTION_BLOCKED",
          fromState: rec.state,
          toState: rec.state,
          actorId: actor.agentId,
          reason: scope + " blocked: explicit human approval required (fail-closed default).",
          manifestSha256: rec.manifest.manifestSha256,
          subjectSha256: null,
          costCpuMs: 0,
        });
        this.commitStore(store);
        throw new OnboardingError(
          check.problem === "INVALID" ? "INVALID_APPROVAL" : "HUMAN_APPROVAL_REQUIRED",
          scope + " requires an explicit human approval record with approver ID, reason and scope hash."
        );
      }
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        workbenchId,
        eventKind: "EXTERNAL_INTERACTION_AUTHORIZED",
        fromState: rec.state,
        toState: rec.state,
        actorId: check.approval.approvedBy,
        reason: scope + " authorized by human approval " + check.approval.approvalId + "; nothing outbound executed.",
        manifestSha256: rec.manifest.manifestSha256,
        subjectSha256: check.approval.scopeHash,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return {
        authorized: true,
        executed: false as const,
        approvalId: check.approval.approvalId,
        scope,
        scopeHash: check.approval.scopeHash,
        note: "Authorization recorded only; this module performs no outbound external communication or commitment.",
      };
    });
  }

  // -------------------------------------------------------------------------
  // Suspension & revocation
  // -------------------------------------------------------------------------

  private async changeStatus(
    actor: OnboardingActor,
    workbenchId: string,
    target: "SUSPENDED" | "REVOKED",
    reason: string
  ): Promise<ExternalWorkbenchRecord> {
    return this.withLock(() => {
      const store = this.loadStore().store;
      const rec = this.findRecord(store, actor.tenantId, workbenchId);
      if (rec.state === "REVOKED") {
        if (target === "REVOKED") return rec;
        throw new OnboardingError("WORKBENCH_REVOKED", "REVOKED is terminal.");
      }
      if (target === "SUSPENDED" && rec.state !== "ADMITTED_ACTIVE") {
        throw new OnboardingError("INVALID_STATE", "Only ADMITTED_ACTIVE external Workbenches can be suspended (current: " + rec.state + ").");
      }
      const at = this.iso();
      const next = this.replaceRecord(store, {
        ...this.payloadOf(rec),
        state: target,
        suspendedAt: target === "SUSPENDED" ? at : rec.suspendedAt,
        revokedAt: target === "REVOKED" ? at : rec.revokedAt,
        updatedAt: at,
        lastReason: reason,
      });
      this.appendAudit(store, {
        tenantId: actor.tenantId,
        workbenchId,
        eventKind: target === "SUSPENDED" ? "SUSPEND" : "REVOKE",
        fromState: rec.state,
        toState: target,
        actorId: actor.agentId,
        reason,
        manifestSha256: rec.manifest.manifestSha256,
        subjectSha256: next.recordSha256,
        costCpuMs: 0,
      });
      this.commitStore(store);
      return next;
    });
  }

  async suspendWorkbench(actor: OnboardingActor, workbenchId: string, reason: string): Promise<ExternalWorkbenchRecord> {
    return this.changeStatus(actor, workbenchId, "SUSPENDED", reason || "Suspended by operator.");
  }

  async revokeWorkbench(actor: OnboardingActor, workbenchId: string, reason: string): Promise<ExternalWorkbenchRecord> {
    return this.changeStatus(actor, workbenchId, "REVOKED", reason || "Revoked by operator.");
  }

  // -------------------------------------------------------------------------
  // Reads, integrity & evidence
  // -------------------------------------------------------------------------

  async listTenantCandidates(tenantId: string): Promise<readonly ExternalWorkbenchRecord[]> {
    return this.withLock(() => this.loadStore().store.records.filter((r) => r.tenantId === tenantId));
  }

  async getRecord(tenantId: string, workbenchId: string): Promise<ExternalWorkbenchRecord> {
    return this.withLock(() => this.findRecord(this.loadStore().store, tenantId, workbenchId));
  }

  async listAudit(tenantId?: string): Promise<readonly OnboardingAuditEntry[]> {
    return this.withLock(() => {
      const entries = this.loadStore().store.auditEntries;
      return tenantId ? entries.filter((e) => e.tenantId === tenantId) : entries;
    });
  }

  async verifyIntegrity(): Promise<{
    readonly ok: boolean;
    readonly epoch: number;
    readonly storeSha256: string;
    readonly auditEntryCount: number;
    readonly auditHeadSha256: string;
  }> {
    return this.withLock(() => {
      const { store, storeSha256 } = this.loadStore();
      const chain = verifyOnboardingAuditChain(store.auditEntries);
      return {
        ok: chain.ok,
        epoch: store.epoch,
        storeSha256,
        auditEntryCount: store.auditEntries.length,
        auditHeadSha256: chain.headSha256,
      };
    });
  }

  async exportEvidenceBundle(): Promise<OnboardingEvidenceBundle> {
    return this.withLock(() => {
      const { store, storeSha256 } = this.loadStore();
      const counts = emptyStateCounts();
      for (const r of store.records) counts[r.state] += 1;
      let outcomes = 0;
      let cpuMs = 0;
      let signed = 0;
      for (const r of store.records) {
        if (r.sandboxReport) {
          signed += 1;
          outcomes += r.sandboxReport.verifiedUsefulOutcomes;
          cpuMs += r.sandboxReport.totalCandidateCpuMs + r.sandboxReport.totalVerifierCpuMs;
        }
      }
      const chain = verifyOnboardingAuditChain(store.auditEntries);
      const payload = {
        schema: ONBOARDING_EVIDENCE_SCHEMA,
        contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT,
        boundaryStrip: BOUNDARY_STRIP,
        truthBoundaries: TRUTH_BOUNDARIES,
        externalInteractionPolicy: EXTERNAL_INTERACTION_POLICY,
        coreValueMetric: CORE_VALUE_METRIC,
        epoch: store.epoch,
        storeSha256,
        auditEntryCount: store.auditEntries.length,
        auditHeadSha256: chain.headSha256,
        integrityVerified: chain.ok,
        countsByState: counts as OnboardingStateCounts,
        admittedActiveCount: counts.ADMITTED_ACTIVE,
        sandboxReportsSigned: signed,
        humanApprovalsRecorded: store.approvals.length,
        sandboxVerifiedUsefulOutcomes: outcomes,
        sandboxCandidateCpuMs: round3(cpuMs),
        sandboxOutcomesPerComputeSecond: cpuMs > 0 ? round6(outcomes / (cpuMs / 1000)) : 0,
        committedChargeMs: round3(store.records.reduce((a, r) => a + r.committedChargeMs, 0)),
        unverifiedAdmissions: 0 as const,
        badCharges: 0 as const,
        externalCommunicationsExecuted: 0 as const,
        externalCommitmentsExecuted: 0 as const,
        records: store.records,
        approvals: store.approvals,
        decisions: store.decisions,
        honestScopeLimits: ONBOARDING_HONEST_SCOPE_LIMITS,
      };
      return deepFreeze({ ...payload, bundleSha256: hashOf(payload) });
    });
  }
}
