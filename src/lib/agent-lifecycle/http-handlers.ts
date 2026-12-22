/**
 * M186 - Agent & Workbench Lifecycle HTTP Handlers & Multi-Instance Runtime
 * (aethel.agent-lifecycle/1).
 *
 * Exposes four additive Next.js App Router handlers:
 *   - GET  /api/v1/orchestrator/lifecycle
 *   - POST /api/v1/orchestrator/lifecycle/provision
 *   - POST /api/v1/orchestrator/lifecycle/[workbenchId]/transition
 *   - POST /api/v1/orchestrator/lifecycle/intents
 *
 * Reuses M184's fail-closed HMAC-SHA256 AgentIdentityAuthority and M185's
 * CloudOrchestratorInstance so lifecycle state and CPU_LIVE experience
 * snapshots stay coherent across independent instances.
 */
import path from "node:path";
import { NextResponse } from "next/server";
import {
  type AgentPrincipal,
  type AgentRole,
  type CpuFamilyId,
  type PortfolioMetricSummary,
} from "../agent-orchestrator-api";
import {
  CloudOrchestratorInstance,
  CloudPersistenceError,
  PostgresOrchestratorCloudStore,
} from "../cloud-persistence-neon";
import { resolveWorkspaceASqlExecutor } from "../unified-workspace-a/persistence";
import {
  AGENT_LIFECYCLE_CONTRACT,
  AGENT_LIFECYCLE_EVIDENCE_SCHEMA,
  AGENT_LIFECYCLE_HONEST_SCOPE_LIMITS,
  BOUNDARY_STRIP,
  HONEST_STATUS_TAGS,
  LifecycleError,
  NO_ACHIEVED_SAVINGS_CLAIM,
  TRUTH_BOUNDARIES,
  VALID_CPU_FAMILIES,
  isCpuFamilyId,
  isLifecycleAction,
  type LifecycleEvidenceBundle,
} from "./contract";
import {
  AgentLifecycleController,
  SqlLifecycleCloudStore,
  type LifecyclePersistenceStore,
  sealLifecycleEvidenceBundle,
} from "./lifecycle-controller";

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  extraHeaders: Record<string, string> = {}
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Aethel-Contract": AGENT_LIFECYCLE_CONTRACT,
      ...extraHeaders,
    },
  });
}

function errorResponse(
  status: number,
  code: string,
  message: string,
  detail: Record<string, string | number | boolean | null> = {}
): NextResponse {
  return jsonResponse(
    {
      ok: false,
      contract: AGENT_LIFECYCLE_CONTRACT,
      error: {
        code,
        message,
        detail,
      },
    },
    status
  );
}

function emptyPortfolioMetrics(tenantId: string): PortfolioMetricSummary {
  return {
    contract: "aethel.universal-failure-protocol/1",
    tenantId,
    metricDefinition: "Verified useful outcomes / Total compute cost",
    substrate: "CPU_LIVE",
    portfolioVerifiedUsefulOutcomes: 0,
    portfolioTotalComputeCostMs: 0,
    portfolioTotalCommittedCostUnits: 0,
    portfolioOutcomesPerComputeSecond: 0,
    sumWorkbenchVerifiedOutcomes: 0,
    sumWorkbenchComputeCostMs: 0,
    reconciled: true,
    unverifiedAdmissions: 0,
    nonCommittedChargeMs: 0,
    workbenches: [],
  };
}

export interface AgentLifecycleRuntimeConfig {
  readonly instanceId: string;
  readonly localCacheDir: string;
  readonly signingSecret: string | null;
  readonly cloudStore: PostgresOrchestratorCloudStore;
  readonly lifecycleStore: LifecyclePersistenceStore;
  readonly allowFaultInjection?: boolean;
  readonly repeats?: number;
  readonly defaultBudgetCostUnits?: number;
  readonly tenantBudgetCostUnits?: number;
  readonly maxFailoverAttempts?: number;
  readonly mismatchQuarantineThreshold?: number;
  readonly now?: () => number;
}

export class AgentLifecycleRuntime {
  readonly instanceId: string;
  readonly cloudInstance: CloudOrchestratorInstance;
  readonly controller: AgentLifecycleController;
  private cpuExecutionCount = 0;

  constructor(config: AgentLifecycleRuntimeConfig) {
    this.instanceId = config.instanceId;
    this.cloudInstance = new CloudOrchestratorInstance({
      instanceId: config.instanceId,
      localCacheDir: config.localCacheDir,
      signingSecret: config.signingSecret,
      cloudStore: config.cloudStore,
      allowFaultInjection: config.allowFaultInjection ?? false,
      repeats: config.repeats,
      defaultBudgetCostUnits: config.defaultBudgetCostUnits,
      tenantBudgetCostUnits: config.tenantBudgetCostUnits,
      maxFailoverAttempts: config.maxFailoverAttempts,
      mismatchQuarantineThreshold: config.mismatchQuarantineThreshold,
      now: config.now,
    });
    this.controller = new AgentLifecycleController(config.lifecycleStore, config.now);
  }

  get identity() {
    return this.cloudInstance.apiRuntime.identity;
  }

  getCpuExecutionCount(): number {
    return this.cpuExecutionCount;
  }

  private async authenticate(
    request: Request
  ): Promise<{ ok: true; principal: AgentPrincipal } | { ok: false; response: NextResponse }> {
    try {
      await this.cloudInstance.syncRevocationsFromCloud();
    } catch (err) {
      return { ok: false, response: this.handleStorageError(err) };
    }
    const verified = this.identity.verifyBearerHeader(request.headers.get("authorization"));
    if (!verified.ok) {
      return {
        ok: false,
        response: errorResponse(verified.httpStatus, verified.code, verified.message),
      };
    }
    return { ok: true, principal: verified.principal };
  }

  private handleStorageError(err: unknown): NextResponse {
    if (err instanceof LifecycleError) {
      return errorResponse(err.httpStatus, err.code, err.message, { ...err.detail });
    }
    if (err instanceof CloudPersistenceError) {
      const status = err.code === "CONCURRENCY_EPOCH_CONFLICT" ? 409 : 503;
      return errorResponse(status, err.code, err.message, { ...err.detail });
    }
    const msg = err instanceof Error ? err.message : "Unexpected lifecycle storage error";
    return errorResponse(503, "STORE_INTEGRITY_ERROR", msg);
  }

  async handleGetLifecycle(request: Request): Promise<NextResponse> {
    const auth = await this.authenticate(request);
    if (!auth.ok) return auth.response;
    const principal = auth.principal;

    const url = new URL(request.url);
    const requestedTenant = url.searchParams.get("tenantId")?.trim() || principal.tenantId;
    const authz = this.identity.authorize(principal, {
      requiredScope: "orchestrator:read",
      targetTenantId: requestedTenant,
    });
    if (!authz.ok) {
      return errorResponse(403, authz.code, authz.message);
    }

    try {
      await this.cloudInstance.hydrateTenantFromCloud(requestedTenant);
      const view = await this.controller.getTenantLifecycleView(requestedTenant);

      const ctrl = this.cloudInstance.apiRuntime.store.getExistingTenantController(requestedTenant);
      const portfolioMetrics: PortfolioMetricSummary = ctrl
        ? ctrl.computePortfolioMetrics()
        : emptyPortfolioMetrics(requestedTenant);

      const evidenceBundle: LifecycleEvidenceBundle = sealLifecycleEvidenceBundle({
        schema: AGENT_LIFECYCLE_EVIDENCE_SCHEMA,
        contract: AGENT_LIFECYCLE_CONTRACT,
        tenantId: requestedTenant,
        instanceId: this.instanceId,
        backendKind: this.controller.store.backendKind,
        substrate: "CPU_LIVE",
        boundaryStrip: BOUNDARY_STRIP,
        truthBoundaries: TRUTH_BOUNDARIES,
        noAchievedSavingsClaim: NO_ACHIEVED_SAVINGS_CLAIM,
        honestStatusTags: HONEST_STATUS_TAGS,
        lifecycleEpoch: view.lifecycleEpoch,
        workbenchCount: view.workbenches.length,
        countsByState: view.countsByState,
        auditEntryCount: view.auditEntries.length,
        auditHeadSha256: view.auditHeadSha256,
        auditChainVerified: view.auditChainVerified,
        portfolioMetrics,
        honestScopeLimits: AGENT_LIFECYCLE_HONEST_SCOPE_LIMITS,
      });

      return jsonResponse(
        {
          ok: true,
          contract: AGENT_LIFECYCLE_CONTRACT,
          tenantId: requestedTenant,
          instanceId: this.instanceId,
          lifecycleEpoch: view.lifecycleEpoch,
          workbenches: view.workbenches,
          countsByState: view.countsByState,
          auditTrail: view.auditEntries,
          auditHeadSha256: view.auditHeadSha256,
          auditChainVerified: view.auditChainVerified,
          portfolioMetrics,
          evidenceBundle,
        },
        200
      );
    } catch (err) {
      return this.handleStorageError(err);
    }
  }

  async handlePostProvision(request: Request): Promise<NextResponse> {
    const auth = await this.authenticate(request);
    if (!auth.ok) return auth.response;
    const principal = auth.principal;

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

    const targetTenantId =
      typeof body.tenantId === "string" && body.tenantId.trim().length > 0
        ? body.tenantId.trim()
        : principal.tenantId;

    const authz = this.identity.authorize(principal, {
      requiredScope: "orchestrator:execute",
      requiredRoles: ["ADMIN", "OPERATOR"],
      targetTenantId,
    });
    if (!authz.ok) {
      return errorResponse(403, authz.code, authz.message);
    }

    const rawFamilies = body.familyIds ?? (body.familyId ? [body.familyId] : undefined);
    if (
      !Array.isArray(rawFamilies) ||
      rawFamilies.length === 0 ||
      !rawFamilies.every(isCpuFamilyId)
    ) {
      return errorResponse(400, "BAD_REQUEST", "familyIds must be a non-empty array of valid CPU families.", {
        allowedFamilies: VALID_CPU_FAMILIES.join(","),
      });
    }
    const familyIds = Array.from(new Set(rawFamilies)) as CpuFamilyId[];

    const workbenchId =
      typeof body.workbenchId === "string" && body.workbenchId.trim().length > 0
        ? body.workbenchId.trim()
        : undefined;
    const autoActivate =
      typeof body.autoActivate === "boolean" ? body.autoActivate : true;
    const reason =
      typeof body.reason === "string" && body.reason.trim().length > 0
        ? body.reason.trim()
        : undefined;

    try {
      const result = await this.controller.provisionWorkbench(principal, {
        workbenchId,
        familyIds,
        autoActivate,
        reason,
      });
      return jsonResponse(
        {
          ok: true,
          contract: AGENT_LIFECYCLE_CONTRACT,
          instanceId: this.instanceId,
          workbench: result.workbench,
          auditEntries: result.auditEntries,
          lifecycleEpoch: result.lifecycleEpoch,
        },
        201
      );
    } catch (err) {
      return this.handleStorageError(err);
    }
  }

  async handlePostTransition(request: Request, workbenchId: string): Promise<NextResponse> {
    const auth = await this.authenticate(request);
    if (!auth.ok) return auth.response;
    const principal = auth.principal;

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

    if (!isLifecycleAction(body.action)) {
      return errorResponse(400, "BAD_REQUEST", "Invalid or missing lifecycle action.");
    }
    const action = body.action;

    const targetTenantId =
      typeof body.tenantId === "string" && body.tenantId.trim().length > 0
        ? body.tenantId.trim()
        : principal.tenantId;

    const requiredRoles: readonly AgentRole[] =
      action === "RECOVER" ? ["RECOVERY_OPERATOR", "ADMIN"] : ["ADMIN", "OPERATOR"];

    const authz = this.identity.authorize(principal, {
      requiredScope: action === "RECOVER" ? "orchestrator:recover" : "orchestrator:execute",
      requiredRoles,
      targetTenantId,
    });
    if (!authz.ok) {
      return errorResponse(403, authz.code, authz.message);
    }

    const oldWorkbenchState =
      body.oldWorkbenchState === "QUARANTINED" || body.oldWorkbenchState === "DRAINING"
        ? body.oldWorkbenchState
        : undefined;
    const replacementWorkbenchId =
      typeof body.replacementWorkbenchId === "string" &&
      body.replacementWorkbenchId.trim().length > 0
        ? body.replacementWorkbenchId.trim()
        : undefined;
    const reason =
      typeof body.reason === "string" && body.reason.trim().length > 0
        ? body.reason.trim()
        : undefined;

    try {
      const result = await this.controller.transitionWorkbench(principal, workbenchId, {
        action,
        reason,
        oldWorkbenchState,
        replacementWorkbenchId,
      });
      return jsonResponse(
        {
          ok: true,
          contract: AGENT_LIFECYCLE_CONTRACT,
          instanceId: this.instanceId,
          workbench: result.workbench,
          replacementWorkbench: result.replacementWorkbench,
          auditEntries: result.auditEntries,
          lifecycleEpoch: result.lifecycleEpoch,
        },
        200
      );
    } catch (err) {
      return this.handleStorageError(err);
    }
  }

  async handlePostLifecycleIntent(request: Request): Promise<NextResponse> {
    const auth = await this.authenticate(request);
    if (!auth.ok) return auth.response;
    const principal = auth.principal;

    const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
    if (!idempotencyKey) {
      return errorResponse(
        400,
        "IDEMPOTENCY_KEY_REQUIRED",
        "Idempotency-Key header is required for POST /api/v1/orchestrator/lifecycle/intents."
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
        : typeof body.maxCostMs === "number" &&
            Number.isFinite(body.maxCostMs) &&
            body.maxCostMs > 0
          ? body.maxCostMs
          : null;
    if (requestedMaxCostMs === null) {
      return errorResponse(400, "BAD_REQUEST", "maxCostMs must be a positive finite number.");
    }

    const authz = this.identity.authorize(principal, {
      requiredScope: "orchestrator:execute",
      targetTenantId,
      targetFamilyId: rawFamily,
      requestedMaxCostMs,
    });
    if (!authz.ok) {
      return errorResponse(403, authz.code, authz.message);
    }

    const requestedWorkbenchId =
      typeof body.workbenchId === "string" && body.workbenchId.trim().length > 0
        ? body.workbenchId.trim()
        : undefined;
    const allowAutoProvision =
      typeof body.allowAutoProvision === "boolean" ? body.allowAutoProvision : false;
    const allowAutoFailover =
      typeof body.allowAutoFailover === "boolean" ? body.allowAutoFailover : false;

    let decision;
    try {
      decision = await this.controller.selectWorkbenchForIntent(principal, {
        familyId: rawFamily,
        requestedWorkbenchId,
        allowAutoProvision,
        allowAutoFailover,
      });
    } catch (err) {
      return this.handleStorageError(err);
    }

    const forwardedPayload: Record<string, unknown> = {
      familyId: rawFamily,
      size: body.size,
      seed: body.seed,
      tenantId: targetTenantId,
      phaseLabel:
        typeof body.phaseLabel === "string" && body.phaseLabel.trim().length > 0
          ? body.phaseLabel.trim()
          : "lifecycle-intent:" + decision.workbench.workbenchId,
    };
    if (requestedMaxCostMs !== undefined) {
      forwardedPayload.maxCostMs = requestedMaxCostMs;
    }
    if (body.faultInjection !== undefined) {
      forwardedPayload.faultInjection = body.faultInjection;
    }

    const forwardedReq = new Request("http://localhost/api/v1/orchestrator/intents", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: request.headers.get("authorization") ?? "",
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify(forwardedPayload),
    });

    const cloudResp = await this.cloudInstance.handlePostIntent(forwardedReq);
    const replayedHeader = cloudResp.headers.get("x-idempotency-replayed") ?? "false";
    const respBody = (await cloudResp.json()) as Record<string, unknown>;

    if (cloudResp.status >= 400) {
      return jsonResponse(
        {
          ...respBody,
          contract: AGENT_LIFECYCLE_CONTRACT,
          instanceId: this.instanceId,
          routedWorkbenchId: decision.workbench.workbenchId,
          routedWorkbenchState: decision.workbench.state,
          failoverTriggered: decision.failoverTriggered,
          autoProvisioned: decision.autoProvisioned,
        },
        cloudResp.status,
        { "X-Idempotency-Replayed": replayedHeader }
      );
    }

    const receipt = respBody.receipt as Record<string, unknown> | undefined;
    const replayed = receipt?.replayed === true;
    const verified = receipt?.terminalState === "COMMITTED";
    const computeMs =
      typeof receipt?.computeCostMs === "number" ? receipt.computeCostMs : 0;

    if (!replayed) {
      this.cpuExecutionCount += 1;
    }

    let latestEpoch = decision.lifecycleEpoch;
    try {
      latestEpoch = await this.controller.recordIntentExecutionOutcome(
        principal,
        decision.workbench.workbenchId,
        {
          familyId: rawFamily,
          verified,
          computeMs,
          replayed,
        }
      );
    } catch (err) {
      return this.handleStorageError(err);
    }

    return jsonResponse(
      {
        ...respBody,
        contract: AGENT_LIFECYCLE_CONTRACT,
        instanceId: this.instanceId,
        routedWorkbenchId: decision.workbench.workbenchId,
        routedWorkbenchState: decision.workbench.state,
        failoverTriggered: decision.failoverTriggered,
        autoProvisioned: decision.autoProvisioned,
        lifecycleEpoch: latestEpoch,
      },
      cloudResp.status,
      { "X-Idempotency-Replayed": replayedHeader }
    );
  }
}

export function createAgentLifecycleRuntime(
  config: AgentLifecycleRuntimeConfig
): AgentLifecycleRuntime {
  return new AgentLifecycleRuntime(config);
}

let activeLifecycleRuntime: AgentLifecycleRuntime | null = null;

export function peekActiveAgentLifecycleRuntime(): AgentLifecycleRuntime | null {
  return activeLifecycleRuntime;
}

export function getActiveAgentLifecycleRuntime(): AgentLifecycleRuntime {
  if (activeLifecycleRuntime) return activeLifecycleRuntime;
  const baseDir =
    process.env.AETHEL_LIFECYCLE_STORE_DIR?.trim() ||
    path.join(process.cwd(), ".aethel", "workspace-a", "lifecycle-cache");
  const signingSecret = process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null;
  const resolved = resolveWorkspaceASqlExecutor();
  const cloudStore = new PostgresOrchestratorCloudStore(resolved.executor);
  const lifecycleStore = new SqlLifecycleCloudStore(resolved.executor);
  activeLifecycleRuntime = new AgentLifecycleRuntime({
    instanceId: process.env.AETHEL_INSTANCE_ID?.trim() || "aethel-lifecycle-default",
    localCacheDir: path.join(baseDir, "orchestrator-cache"),
    signingSecret,
    cloudStore,
    lifecycleStore,
    allowFaultInjection: false,
  });
  return activeLifecycleRuntime;
}

export function setActiveAgentLifecycleRuntime(runtime: AgentLifecycleRuntime | null): void {
  activeLifecycleRuntime = runtime;
}
