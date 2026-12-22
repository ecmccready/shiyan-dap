/**
 * M184 - Contained Agent Orchestrator API Runtime & HTTP Route Handlers.
 *
 * Wraps M183 UniversalFailureProtocolController per tenant behind an
 * OrchestratorRuntimeStore adapter boundary (currently local filesystem atomic
 * epochs; designed for M185 Neon Postgres persistence without changing any
 * HTTP route or identity contract).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  UniversalFailureProtocolController,
  type ContainedIntentRequest,
} from "../universal-failure-protocol";
import {
  AGENT_API_AUDIT_SCHEMA,
  AGENT_API_EVIDENCE_SCHEMA,
  AGENT_API_HONEST_SCOPE_LIMITS,
  AGENT_ORCHESTRATOR_API_CONTRACT,
  BOUNDARY_STRIP,
  HONEST_STATUS_TAGS,
  NO_ACHIEVED_SAVINGS_CLAIM,
  TRUTH_BOUNDARIES,
  VALID_CPU_FAMILIES,
  VALID_PROTOCOL_FAULTS,
  type AgentPrincipal,
  type AgentRole,
  type ApiAuditEntry,
  type ApiAuditEntryPayload,
  type ApiAuditOutcome,
  type ApiErrorCode,
  type ApiErrorEnvelope,
  type ApiEvidenceBundle,
  type ApiEvidenceBundlePayload,
  type ContainedTransactionReceipt,
  type CpuFamilyId,
  type OrchestratorRuntimeStore,
  type ProtocolFaultInjection,
  type ProtocolRole,
  type WorkbenchListItem,
} from "./contract";
import { AgentIdentityRegistry } from "./identity";

const GENESIS_SHA256 = "0".repeat(64);

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalize).join(",") + "]";
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return (
    "{" +
    keys.map((k) => JSON.stringify(k) + ":" + canonicalize(rec[k])).join(",") +
    "}"
  );
}

function sha256Of(value: unknown): string {
  return crypto.createHash("sha256").update(canonicalize(value)).digest("hex");
}

function mapAgentRoleToProtocolRole(role: AgentRole): ProtocolRole {
  switch (role) {
    case "ADMIN":
    case "OPERATOR":
      return "WORKSPACE_OPERATOR";
    case "EXECUTOR":
      return "WORKBENCH_EXECUTOR";
    case "AUDITOR":
      return "AUDITOR";
    case "RECOVERY_OPERATOR":
      return "RECOVERY_OPERATOR";
  }
}

function sanitizeTenantDirName(tenantId: string): string {
  const safe = tenantId.replace(/[^a-zA-Z0-9._-]/g, "_");
  const digest = crypto.createHash("sha256").update(tenantId).digest("hex").slice(0, 12);
  return safe.slice(0, 48) + "-" + digest;
}

interface RevocationFileRecord {
  readonly schema: "aethel.agent-orchestrator-revocations/1";
  readonly revocations: readonly {
    readonly tokenId: string;
    readonly revokedAtIso: string;
    readonly revokedByAgentId: string;
    readonly reason: string;
  }[];
}

export interface FilesystemStoreConfig {
  readonly storeDir: string;
  readonly workspaceIdPrefix?: string;
  readonly repeats?: number;
  readonly defaultBudgetCostUnits?: number;
  readonly tenantBudgetCostUnits?: number;
  readonly maxFailoverAttempts?: number;
  readonly mismatchQuarantineThreshold?: number;
}

export class FilesystemOrchestratorRuntimeStore implements OrchestratorRuntimeStore {
  readonly kind = "filesystem-atomic" as const;
  readonly storeDir: string;
  private readonly workspaceIdPrefix: string;
  private readonly repeats: number;
  private readonly defaultBudgetCostUnits: number;
  private readonly tenantBudgetCostUnits: number;
  private readonly maxFailoverAttempts: number;
  private readonly mismatchQuarantineThreshold: number;
  private readonly controllers = new Map<string, UniversalFailureProtocolController>();

  constructor(config: FilesystemStoreConfig) {
    this.storeDir = config.storeDir;
    this.workspaceIdPrefix = config.workspaceIdPrefix ?? "ws-api";
    this.repeats = config.repeats ?? 3;
    this.defaultBudgetCostUnits = config.defaultBudgetCostUnits ?? 25;
    this.tenantBudgetCostUnits = config.tenantBudgetCostUnits ?? 200;
    this.maxFailoverAttempts = config.maxFailoverAttempts ?? 2;
    this.mismatchQuarantineThreshold = config.mismatchQuarantineThreshold ?? 2;
    fs.mkdirSync(path.join(this.storeDir, "tenants"), { recursive: true });
  }

  private tenantDir(tenantId: string): string {
    return path.join(this.storeDir, "tenants", sanitizeTenantDirName(tenantId));
  }

  private revocationsFilePath(): string {
    return path.join(this.storeDir, "identities-revocations.json");
  }

  hasTenant(tenantId: string): boolean {
    if (this.controllers.has(tenantId)) return true;
    const metaPath = path.join(this.tenantDir(tenantId), "metadata.json");
    return fs.existsSync(metaPath);
  }

  getExistingTenantController(tenantId: string): UniversalFailureProtocolController | null {
    const cached = this.controllers.get(tenantId);
    if (cached) return cached;
    const dir = this.tenantDir(tenantId);
    const metaPath = path.join(dir, "metadata.json");
    if (!fs.existsSync(metaPath)) return null;
    const opened = UniversalFailureProtocolController.open(dir);
    if (!opened.ok) {
      throw new Error("Store integrity check failed for tenant " + tenantId + ": " + opened.reason);
    }
    this.controllers.set(tenantId, opened.controller);
    return opened.controller;
  }

  getOrCreateTenantController(tenantId: string): UniversalFailureProtocolController {
    const existing = this.getExistingTenantController(tenantId);
    if (existing) return existing;
    const dir = this.tenantDir(tenantId);
    fs.mkdirSync(dir, { recursive: true });
    const ctrl = UniversalFailureProtocolController.create({
      storageDir: dir,
      workspaceId: this.workspaceIdPrefix + "-" + sanitizeTenantDirName(tenantId),
      tenantId,
      repeats: this.repeats,
      defaultBudgetCostUnits: this.defaultBudgetCostUnits,
      tenantBudgetCostUnits: this.tenantBudgetCostUnits,
      maxFailoverAttempts: this.maxFailoverAttempts,
      mismatchQuarantineThreshold: this.mismatchQuarantineThreshold,
    });
    this.controllers.set(tenantId, ctrl);
    return ctrl;
  }

  syncPrincipal(tenantId: string, principal: AgentPrincipal): void {
    const ctrl = this.getOrCreateTenantController(tenantId);
    ctrl.registerPrincipal(
      {
        principalId: principal.agentId,
        tenantId: principal.tenantId,
        role: mapAgentRoleToProtocolRole(principal.role),
      },
      principal.allowedWorkbenches
    );
  }

  private readRevocationFile(): RevocationFileRecord {
    const filePath = this.revocationsFilePath();
    if (!fs.existsSync(filePath)) {
      return {
        schema: "aethel.agent-orchestrator-revocations/1",
        revocations: [],
      };
    }
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as RevocationFileRecord;
    if (
      !parsed ||
      parsed.schema !== "aethel.agent-orchestrator-revocations/1" ||
      !Array.isArray(parsed.revocations)
    ) {
      throw new Error("Corrupted revocation store file");
    }
    return parsed;
  }

  listRevokedTokenIds(): readonly string[] {
    const rec = this.readRevocationFile();
    return rec.revocations.map((entry) => entry.tokenId);
  }

  persistRevokedTokenId(
    tokenId: string,
    revokedAtIso: string,
    revokedByAgentId: string,
    reason: string
  ): void {
    const current = this.readRevocationFile();
    if (current.revocations.some((entry) => entry.tokenId === tokenId)) {
      return;
    }
    const next: RevocationFileRecord = {
      schema: "aethel.agent-orchestrator-revocations/1",
      revocations: [
        ...current.revocations,
        { tokenId, revokedAtIso, revokedByAgentId, reason },
      ],
    };
    const filePath = this.revocationsFilePath();
    const tmpPath = filePath + ".tmp." + process.pid + "." + crypto.randomBytes(6).toString("hex");
    fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2) + "\n", "utf8");
    fs.renameSync(tmpPath, filePath);
  }
}

export function sealApiEvidenceBundle(payload: ApiEvidenceBundlePayload): ApiEvidenceBundle {
  return Object.freeze({
    ...payload,
    bundleSha256: sha256Of(payload),
  });
}

export function verifyApiEvidenceBundleSeal(bundle: ApiEvidenceBundle): boolean {
  const { bundleSha256, ...payload } = bundle;
  return sha256Of(payload) === bundleSha256;
}

export interface AgentOrchestratorApiRuntimeConfig {
  readonly storeDir: string;
  readonly signingSecret: string | null;
  readonly allowFaultInjection?: boolean;
  readonly repeats?: number;
  readonly defaultBudgetCostUnits?: number;
  readonly tenantBudgetCostUnits?: number;
  readonly maxFailoverAttempts?: number;
  readonly mismatchQuarantineThreshold?: number;
  readonly now?: () => number;
  readonly customStore?: OrchestratorRuntimeStore;
}

function jsonResponse(
  body: unknown,
  status: number,
  extraHeaders?: Readonly<Record<string, string>>
): NextResponse {
  const headers: Record<string, string> = {
    "Cache-Control": "no-store",
    "X-Aethel-Contract": AGENT_ORCHESTRATOR_API_CONTRACT,
    ...(extraHeaders ?? {}),
  };
  return NextResponse.json(body, { status, headers });
}

function errorResponse(
  status: number,
  code: ApiErrorCode,
  message: string,
  detail?: Readonly<Record<string, string | number | boolean | null>>,
  receipt?: ContainedTransactionReceipt,
  extraHeaders?: Readonly<Record<string, string>>
): NextResponse {
  const envelope: ApiErrorEnvelope = {
    ok: false,
    contract: AGENT_ORCHESTRATOR_API_CONTRACT,
    error: detail ? { code, message, detail } : { code, message },
    ...(receipt ? { receipt } : {}),
  };
  return jsonResponse(envelope, status, extraHeaders);
}

function isCpuFamilyId(value: unknown): value is CpuFamilyId {
  return typeof value === "string" && (VALID_CPU_FAMILIES as readonly string[]).includes(value);
}

function isProtocolFaultInjection(value: unknown): value is ProtocolFaultInjection {
  return typeof value === "string" && (VALID_PROTOCOL_FAULTS as readonly string[]).includes(value);
}

export class AgentOrchestratorApiRuntime {
  readonly store: OrchestratorRuntimeStore;
  readonly identity: AgentIdentityRegistry;
  readonly allowFaultInjection: boolean;
  private readonly now: () => number;
  private readonly auditLog: ApiAuditEntry[] = [];
  private cpuExecutionCount = 0;

  constructor(config: AgentOrchestratorApiRuntimeConfig) {
    this.now = config.now ?? (() => Date.now());
    this.allowFaultInjection = config.allowFaultInjection ?? false;
    this.store =
      config.customStore ??
      new FilesystemOrchestratorRuntimeStore({
        storeDir: config.storeDir,
        repeats: config.repeats,
        defaultBudgetCostUnits: config.defaultBudgetCostUnits,
        tenantBudgetCostUnits: config.tenantBudgetCostUnits,
        maxFailoverAttempts: config.maxFailoverAttempts,
        mismatchQuarantineThreshold: config.mismatchQuarantineThreshold,
      });

    const initialRevoked = this.store.listRevokedTokenIds();
    this.identity = new AgentIdentityRegistry({
      signingSecret: config.signingSecret,
      initialRevokedTokenIds: initialRevoked,
      onRevoke: (tokenId, revokedAtIso, revokedByAgentId, reason) => {
        this.store.persistRevokedTokenId(tokenId, revokedAtIso, revokedByAgentId, reason);
      },
      now: this.now,
    });
  }

  getCpuExecutionCount(): number {
    return this.cpuExecutionCount;
  }

  getAuditLog(): readonly ApiAuditEntry[] {
    return Object.freeze([...this.auditLog]);
  }

  getAuditHeadSha256(): string {
    return this.auditLog.length === 0
      ? GENESIS_SHA256
      : this.auditLog[this.auditLog.length - 1].entrySha256;
  }

  private recordAudit(input: {
    readonly method: string;
    readonly route: string;
    readonly tenantId: string | null;
    readonly agentId: string | null;
    readonly tokenId: string | null;
    readonly httpStatus: number;
    readonly outcome: ApiAuditOutcome;
    readonly errorCode: ApiErrorCode | null;
    readonly cpuExecuted: boolean;
    readonly detail: Readonly<Record<string, string | number | boolean | null>>;
  }): ApiAuditEntry {
    const payload: ApiAuditEntryPayload = {
      schema: AGENT_API_AUDIT_SCHEMA,
      sequence: this.auditLog.length + 1,
      timestampIso: new Date(this.now()).toISOString(),
      prevSha256: this.getAuditHeadSha256(),
      method: input.method,
      route: input.route,
      tenantId: input.tenantId,
      agentId: input.agentId,
      tokenId: input.tokenId,
      httpStatus: input.httpStatus,
      outcome: input.outcome,
      errorCode: input.errorCode,
      cpuExecuted: input.cpuExecuted,
      detail: Object.freeze({ ...input.detail }),
    };
    const entry: ApiAuditEntry = Object.freeze({
      ...payload,
      entrySha256: sha256Of(payload),
    });
    this.auditLog.push(entry);
    return entry;
  }

  private authenticate(
    request: Request,
    route: string
  ): { readonly ok: true; readonly principal: AgentPrincipal } | { readonly ok: false; readonly response: NextResponse } {
    const verified = this.identity.verifyBearerHeader(request.headers.get("authorization"));
    if (!verified.ok) {
      this.recordAudit({
        method: request.method,
        route,
        tenantId: verified.tenantId,
        agentId: verified.agentId,
        tokenId: verified.tokenId,
        httpStatus: verified.httpStatus,
        outcome: "AUTH_REFUSED",
        errorCode: verified.code,
        cpuExecuted: false,
        detail: { reason: verified.message },
      });
      return {
        ok: false,
        response: errorResponse(verified.httpStatus, verified.code, verified.message),
      };
    }
    return { ok: true, principal: verified.principal };
  }

  async handlePostIntent(request: Request): Promise<NextResponse> {
    const route = "/api/v1/orchestrator/intents";
    const auth = this.authenticate(request, route);
    if (!auth.ok) return auth.response;
    const principal = auth.principal;

    const scopeCheck = this.identity.authorize(principal, {
      requiredScope: "orchestrator:execute",
    });
    if (!scopeCheck.ok) {
      this.recordAudit({
        method: "POST",
        route,
        tenantId: principal.tenantId,
        agentId: principal.agentId,
        tokenId: principal.tokenId,
        httpStatus: 403,
        outcome: "PERMISSION_REFUSED",
        errorCode: scopeCheck.code,
        cpuExecuted: false,
        detail: { reason: scopeCheck.message },
      });
      return errorResponse(403, scopeCheck.code, scopeCheck.message);
    }

    const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
    if (!idempotencyKey) {
      return errorResponse(
        400,
        "IDEMPOTENCY_KEY_REQUIRED",
        "Idempotency-Key header is required for POST /api/v1/orchestrator/intents."
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return errorResponse(400, "BAD_REQUEST", "Request body must be valid JSON.");
    }

    if (typeof rawBody !== "object" || rawBody === null || Array.isArray(rawBody)) {
      return errorResponse(400, "BAD_REQUEST", "Request body must be a JSON object.");
    }
    const body = rawBody as Record<string, unknown>;

    const rawFamily = body.family ?? body.familyId;
    if (!isCpuFamilyId(rawFamily)) {
      return errorResponse(400, "BAD_REQUEST", "Invalid or missing workload family.", {
        allowedFamilies: VALID_CPU_FAMILIES.join(","),
      });
    }

    if (typeof body.size !== "number" || !Number.isInteger(body.size) || body.size <= 0) {
      return errorResponse(400, "BAD_REQUEST", "size must be a positive integer.");
    }

    if (typeof body.seed !== "number" || !Number.isInteger(body.seed)) {
      return errorResponse(400, "BAD_REQUEST", "seed must be an integer.");
    }

    const targetTenantId =
      typeof body.tenantId === "string" && body.tenantId.trim().length > 0
        ? body.tenantId.trim()
        : principal.tenantId;

    const requestedMaxCostMs =
      body.maxCostMs === undefined
        ? undefined
        : typeof body.maxCostMs === "number" && Number.isFinite(body.maxCostMs) && body.maxCostMs > 0
          ? body.maxCostMs
          : null;
    if (requestedMaxCostMs === null) {
      return errorResponse(400, "BAD_REQUEST", "maxCostMs must be a positive finite number when provided.");
    }

    let protocolFault: ProtocolFaultInjection = "NONE";
    if (body.faultInjection !== undefined && body.faultInjection !== "NONE") {
      if (!this.allowFaultInjection) {
        return errorResponse(
          400,
          "BAD_REQUEST",
          "faultInjection is disabled in production runtime."
        );
      }
      if (!isProtocolFaultInjection(body.faultInjection)) {
        return errorResponse(400, "BAD_REQUEST", "Unknown faultInjection value.");
      }
      protocolFault = body.faultInjection;
    }

    const phaseLabel =
      typeof body.phaseLabel === "string" && body.phaseLabel.trim().length > 0
        ? body.phaseLabel.trim()
        : "api-intent";

    const authz = this.identity.authorize(principal, {
      requiredScope: "orchestrator:execute",
      targetTenantId,
      targetFamilyId: rawFamily,
      requestedMaxCostMs,
    });
    if (!authz.ok) {
      this.recordAudit({
        method: "POST",
        route,
        tenantId: targetTenantId,
        agentId: principal.agentId,
        tokenId: principal.tokenId,
        httpStatus: 403,
        outcome: "PERMISSION_REFUSED",
        errorCode: authz.code,
        cpuExecuted: false,
        detail: {
          familyId: rawFamily,
          reason: authz.message,
          requestedMaxCostMs: requestedMaxCostMs ?? null,
        },
      });
      return errorResponse(403, authz.code, authz.message);
    }

    let ctrl;
    try {
      this.store.syncPrincipal(targetTenantId, principal);
      ctrl = this.store.getOrCreateTenantController(targetTenantId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Store integrity error";
      return errorResponse(503, "STORE_INTEGRITY_ERROR", msg);
    }

    const intentReq: ContainedIntentRequest = {
      idempotencyKey,
      principalId: principal.agentId,
      familyId: rawFamily,
      size: body.size,
      seed: body.seed,
      phaseLabel,
      protocolFault,
    };

    const receipt = ctrl.submitContainedIntent(intentReq);
    const didExecuteCpu = !receipt.replayed && receipt.rejectionReason !== "REJECTED_IDEMPOTENCY_CONFLICT";
    if (didExecuteCpu) {
      this.cpuExecutionCount += 1;
    }

    if (receipt.rejectionReason === "REJECTED_IDEMPOTENCY_CONFLICT") {
      this.recordAudit({
        method: "POST",
        route,
        tenantId: targetTenantId,
        agentId: principal.agentId,
        tokenId: principal.tokenId,
        httpStatus: 409,
        outcome: "INTENT_CONFLICT",
        errorCode: "IDEMPOTENCY_CONFLICT",
        cpuExecuted: false,
        detail: { idempotencyKey, familyId: rawFamily },
      });
      return errorResponse(
        409,
        "IDEMPOTENCY_CONFLICT",
        "Idempotency-Key was already used with a different intent payload.",
        { idempotencyKey },
        receipt,
        { "X-Idempotency-Replayed": "false" }
      );
    }

    if (
      receipt.terminalState === "COMMITTED" ||
      receipt.terminalState === "FAILED_OVER_AND_COMMITTED"
    ) {
      const outcome: ApiAuditOutcome = receipt.replayed
        ? "INTENT_REPLAYED"
        : receipt.terminalState === "FAILED_OVER_AND_COMMITTED"
          ? "INTENT_FAILED_OVER_AND_COMMITTED"
          : "INTENT_COMMITTED";
      this.recordAudit({
        method: "POST",
        route,
        tenantId: targetTenantId,
        agentId: principal.agentId,
        tokenId: principal.tokenId,
        httpStatus: 200,
        outcome,
        errorCode: null,
        cpuExecuted: didExecuteCpu,
        detail: {
          idempotencyKey,
          familyId: rawFamily,
          workbenchId: receipt.workbenchId,
          replayed: receipt.replayed,
          computeCostMs: receipt.computeCostMs,
        },
      });
      return jsonResponse(
        {
          ok: true,
          contract: AGENT_ORCHESTRATOR_API_CONTRACT,
          replayed: receipt.replayed,
          receipt,
        },
        200,
        { "X-Idempotency-Replayed": receipt.replayed ? "true" : "false" }
      );
    }

    const status = receipt.failureClass === "PERSISTENCE_WRITE_FAILURE" ? 503 : 422;
    this.recordAudit({
      method: "POST",
      route,
      tenantId: targetTenantId,
      agentId: principal.agentId,
      tokenId: principal.tokenId,
      httpStatus: status,
      outcome: "INTENT_CONTAINED_FAILURE",
      errorCode: "CONTAINED_FAILURE",
      cpuExecuted: didExecuteCpu,
      detail: {
        idempotencyKey,
        familyId: rawFamily,
        terminalState: receipt.terminalState,
        failureClass: receipt.failureClass,
        rejectionReason: receipt.rejectionReason,
      },
    });
    return errorResponse(
      status,
      "CONTAINED_FAILURE",
      "Intent reached contained non-committed terminal state: " + receipt.terminalState,
      {
        terminalState: receipt.terminalState,
        failureClass: receipt.failureClass,
        rejectionReason: receipt.rejectionReason,
      },
      receipt,
      { "X-Idempotency-Replayed": receipt.replayed ? "true" : "false" }
    );
  }

  async handleGetWorkbenches(request: Request): Promise<NextResponse> {
    const route = "/api/v1/orchestrator/workbenches";
    const auth = this.authenticate(request, route);
    if (!auth.ok) return auth.response;
    const principal = auth.principal;

    const url = new URL(request.url);
    const requestedTenantId = url.searchParams.get("tenantId")?.trim() || principal.tenantId;

    const authz = this.identity.authorize(principal, {
      requiredScope: "orchestrator:read",
      targetTenantId: requestedTenantId,
    });
    if (!authz.ok) {
      this.recordAudit({
        method: "GET",
        route,
        tenantId: requestedTenantId,
        agentId: principal.agentId,
        tokenId: principal.tokenId,
        httpStatus: 403,
        outcome: "PERMISSION_REFUSED",
        errorCode: authz.code,
        cpuExecuted: false,
        detail: { reason: authz.message },
      });
      return errorResponse(403, authz.code, authz.message);
    }

    let ctrl;
    try {
      ctrl = this.store.getExistingTenantController(principal.tenantId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Store integrity error";
      return errorResponse(503, "STORE_INTEGRITY_ERROR", msg);
    }

    const items: WorkbenchListItem[] = [];
    if (ctrl) {
      const metrics = ctrl.computePortfolioMetrics();
      const rowById = new Map(metrics.workbenches.map((r) => [r.workbenchId, r]));
      for (const rec of ctrl.listWorkbenchRecords()) {
        if (rec.tenantId !== principal.tenantId) continue;
        if (
          principal.allowedWorkbenches !== null &&
          !principal.allowedWorkbenches.includes(rec.workbenchId)
        ) {
          continue;
        }
        const row = rowById.get(rec.workbenchId);
        items.push({
          workbenchId: rec.workbenchId,
          tenantId: rec.tenantId,
          domainId: rec.domainId,
          specialization: rec.specialization,
          status: rec.status,
          budgetCostUnits: rec.spec.budgetCostUnits,
          experienceCapacity: rec.spec.experienceCapacity,
          experienceRecordCount: row?.experienceRecordCount ?? 0,
          verifiedUsefulOutcomes: row?.verifiedUsefulOutcomes ?? 0,
          totalComputeCostMs: row?.totalComputeCostMs ?? 0,
          totalCommittedCostUnits: row?.totalCommittedCostUnits ?? 0,
          outcomesPerComputeSecond: row?.outcomesPerComputeSecond ?? 0,
          consecutiveFaults: rec.consecutiveFaults,
          totalFaults: rec.totalFaults,
          quarantineReason: rec.quarantineReason,
          quarantinedByFailureClass: rec.quarantinedByFailureClass,
          replacedByWorkbenchId: rec.replacedByWorkbenchId,
          recoveredAtIso: rec.recoveredAtIso,
          recoveredByPrincipalId: rec.recoveredByPrincipalId,
        });
      }
    }

    this.recordAudit({
      method: "GET",
      route,
      tenantId: principal.tenantId,
      agentId: principal.agentId,
      tokenId: principal.tokenId,
      httpStatus: 200,
      outcome: "WORKBENCHES_READ",
      errorCode: null,
      cpuExecuted: false,
      detail: { count: items.length },
    });

    return jsonResponse(
      {
        ok: true,
        contract: AGENT_ORCHESTRATOR_API_CONTRACT,
        tenantId: principal.tenantId,
        substrate: "CPU_LIVE",
        metricDefinition: "Verified useful outcomes / Total compute cost",
        workbenches: items,
      },
      200
    );
  }

  async handleGetEvidence(request: Request): Promise<NextResponse> {
    const route = "/api/v1/orchestrator/evidence";
    const auth = this.authenticate(request, route);
    if (!auth.ok) return auth.response;
    const principal = auth.principal;

    const url = new URL(request.url);
    const requestedTenantId = url.searchParams.get("tenantId")?.trim() || principal.tenantId;

    const authz = this.identity.authorize(principal, {
      requiredScope: "orchestrator:evidence",
      targetTenantId: requestedTenantId,
    });
    if (!authz.ok) {
      this.recordAudit({
        method: "GET",
        route,
        tenantId: requestedTenantId,
        agentId: principal.agentId,
        tokenId: principal.tokenId,
        httpStatus: 403,
        outcome: "PERMISSION_REFUSED",
        errorCode: authz.code,
        cpuExecuted: false,
        detail: { reason: authz.message },
      });
      return errorResponse(403, authz.code, authz.message);
    }

    let ctrl;
    try {
      ctrl = this.store.getOrCreateTenantController(principal.tenantId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Store integrity error";
      return errorResponse(503, "STORE_INTEGRITY_ERROR", msg);
    }

    const protocolEvidence = ctrl.buildEvidenceBundle();
    const auditEntry = this.recordAudit({
      method: "GET",
      route,
      tenantId: principal.tenantId,
      agentId: principal.agentId,
      tokenId: principal.tokenId,
      httpStatus: 200,
      outcome: "EVIDENCE_READ",
      errorCode: null,
      cpuExecuted: false,
      detail: {
        verifiedOutcomes: protocolEvidence.portfolioMetrics.portfolioVerifiedUsefulOutcomes,
        reconciled: protocolEvidence.portfolioMetrics.reconciled,
      },
    });

    const bundlePayload: ApiEvidenceBundlePayload = {
      schema: AGENT_API_EVIDENCE_SCHEMA,
      contract: AGENT_ORCHESTRATOR_API_CONTRACT,
      tenantId: principal.tenantId,
      substrate: "CPU_LIVE",
      boundaryStrip: BOUNDARY_STRIP,
      truthBoundaries: TRUTH_BOUNDARIES,
      noAchievedSavingsClaim: NO_ACHIEVED_SAVINGS_CLAIM,
      honestStatusTags: HONEST_STATUS_TAGS,
      protocolEvidence,
      apiAuditCount: this.auditLog.length,
      apiAuditHeadSha256: auditEntry.entrySha256,
      honestScopeLimits: AGENT_API_HONEST_SCOPE_LIMITS,
    };
    const evidence = sealApiEvidenceBundle(bundlePayload);

    return jsonResponse(
      {
        ok: true,
        contract: AGENT_ORCHESTRATOR_API_CONTRACT,
        evidence,
      },
      200
    );
  }

  async handlePostRecoverWorkbench(request: Request, workbenchId: string): Promise<NextResponse> {
    const route = "/api/v1/orchestrator/workbenches/[workbenchId]/recover";
    const auth = this.authenticate(request, route);
    if (!auth.ok) return auth.response;
    const principal = auth.principal;

    let body: Record<string, unknown> = {};
    const rawText = await request.text();
    if (rawText.trim().length > 0) {
      try {
        const parsed: unknown = JSON.parse(rawText);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          return errorResponse(400, "BAD_REQUEST", "Request body must be a JSON object.");
        }
        body = parsed as Record<string, unknown>;
      } catch {
        return errorResponse(400, "BAD_REQUEST", "Request body must be valid JSON.");
      }
    }

    const targetTenantId =
      typeof body.tenantId === "string" && body.tenantId.trim().length > 0
        ? body.tenantId.trim()
        : principal.tenantId;
    const reason =
      typeof body.reason === "string" && body.reason.trim().length > 0
        ? body.reason.trim()
        : "Operator recovery request via M184 API";

    const authz = this.identity.authorize(principal, {
      requiredScope: "orchestrator:recover",
      requiredRoles: ["RECOVERY_OPERATOR", "ADMIN"],
      targetTenantId,
      targetWorkbenchId: workbenchId,
    });
    if (!authz.ok) {
      this.recordAudit({
        method: "POST",
        route,
        tenantId: targetTenantId,
        agentId: principal.agentId,
        tokenId: principal.tokenId,
        httpStatus: 403,
        outcome: "PERMISSION_REFUSED",
        errorCode: authz.code,
        cpuExecuted: false,
        detail: { workbenchId, reason: authz.message },
      });
      return errorResponse(403, authz.code, authz.message);
    }

    let ctrl;
    try {
      ctrl = this.store.getExistingTenantController(targetTenantId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Store integrity error";
      return errorResponse(503, "STORE_INTEGRITY_ERROR", msg);
    }

    if (!ctrl || !ctrl.getWorkbenchRecord(workbenchId)) {
      return errorResponse(404, "WORKBENCH_NOT_FOUND", "Workbench not found for tenant.", {
        workbenchId,
      });
    }

    this.store.syncPrincipal(targetTenantId, principal);
    const result = ctrl.recoverQuarantinedWorkbench(principal.agentId, workbenchId, reason);

    if (!result.ok) {
      this.recordAudit({
        method: "POST",
        route,
        tenantId: targetTenantId,
        agentId: principal.agentId,
        tokenId: principal.tokenId,
        httpStatus: 422,
        outcome: "WORKBENCH_RECOVERY_REJECTED",
        errorCode: "CONTAINED_FAILURE",
        cpuExecuted: false,
        detail: { workbenchId, reason: result.reason },
      });
      return errorResponse(422, "CONTAINED_FAILURE", result.reason, {
        workbenchId,
        incidentId: result.incidentId,
      });
    }

    this.recordAudit({
      method: "POST",
      route,
      tenantId: targetTenantId,
      agentId: principal.agentId,
      tokenId: principal.tokenId,
      httpStatus: 200,
      outcome: "WORKBENCH_RECOVERED",
      errorCode: null,
      cpuExecuted: false,
      detail: { workbenchId, reason },
    });

    return jsonResponse(
      {
        ok: true,
        contract: AGENT_ORCHESTRATOR_API_CONTRACT,
        recovery: result,
      },
      200
    );
  }

  async handlePostRevokeIdentity(request: Request): Promise<NextResponse> {
    const route = "/api/v1/orchestrator/identities/revoke";
    const auth = this.authenticate(request, route);
    if (!auth.ok) return auth.response;
    const principal = auth.principal;

    const authz = this.identity.authorize(principal, {
      requiredScope: "orchestrator:identity:manage",
      requiredRoles: ["ADMIN"],
    });
    if (!authz.ok) {
      this.recordAudit({
        method: "POST",
        route,
        tenantId: principal.tenantId,
        agentId: principal.agentId,
        tokenId: principal.tokenId,
        httpStatus: 403,
        outcome: "PERMISSION_REFUSED",
        errorCode: authz.code,
        cpuExecuted: false,
        detail: { reason: authz.message },
      });
      return errorResponse(403, authz.code, authz.message);
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return errorResponse(400, "BAD_REQUEST", "Request body must be valid JSON.");
    }
    if (typeof rawBody !== "object" || rawBody === null || Array.isArray(rawBody)) {
      return errorResponse(400, "BAD_REQUEST", "Request body must be a JSON object.");
    }
    const body = rawBody as Record<string, unknown>;
    const tokenId = typeof body.tokenId === "string" ? body.tokenId.trim() : "";
    if (!tokenId) {
      return errorResponse(400, "BAD_REQUEST", "tokenId is required.");
    }
    const reason =
      typeof body.reason === "string" && body.reason.trim().length > 0
        ? body.reason.trim()
        : "Revoked by admin via M184 API";

    const revoked = this.identity.revokeToken(principal, tokenId, reason);
    if (!revoked.ok) {
      return errorResponse(revoked.httpStatus, revoked.code, revoked.message);
    }

    this.recordAudit({
      method: "POST",
      route,
      tenantId: principal.tenantId,
      agentId: principal.agentId,
      tokenId: principal.tokenId,
      httpStatus: 200,
      outcome: "IDENTITY_REVOKED",
      errorCode: null,
      cpuExecuted: false,
      detail: { targetTokenId: revoked.tokenId, alreadyRevoked: revoked.alreadyRevoked },
    });

    return jsonResponse(
      {
        ok: true,
        contract: AGENT_ORCHESTRATOR_API_CONTRACT,
        revoked: true,
        tokenId: revoked.tokenId,
        revokedAtIso: revoked.revokedAtIso,
        alreadyRevoked: revoked.alreadyRevoked,
      },
      200
    );
  }
}

export function createAgentOrchestratorApiRuntime(
  config: AgentOrchestratorApiRuntimeConfig
): AgentOrchestratorApiRuntime {
  return new AgentOrchestratorApiRuntime(config);
}

let activeRuntime: AgentOrchestratorApiRuntime | null = null;

export function peekActiveOrchestratorApiRuntime(): AgentOrchestratorApiRuntime | null {
  return activeRuntime;
}

export function getActiveOrchestratorApiRuntime(): AgentOrchestratorApiRuntime {
  if (activeRuntime) return activeRuntime;
  const storeDir =
    process.env.AETHEL_ORCHESTRATOR_STORE_DIR?.trim() ||
    path.join(process.cwd(), ".aethel", "workspace-a", "orchestrator-cache");
  const signingSecret = process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null;
  activeRuntime = new AgentOrchestratorApiRuntime({
    storeDir,
    signingSecret,
    allowFaultInjection: false,
  });
  return activeRuntime;
}

export function setActiveOrchestratorApiRuntime(runtime: AgentOrchestratorApiRuntime | null): void {
  activeRuntime = runtime;
}
