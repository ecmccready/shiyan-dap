/**
 * M185 - Multi-Instance Cloud-Synchronized Orchestrator Runtime
 * (aethel.cloud-persistence-neon/1).
 *
 * Wraps M184's AgentOrchestratorApiRuntime with per-instance isolated local
 * working cache directories and transactional Neon Postgres synchronization via
 * PostgresOrchestratorCloudStore.
 *
 * Enables independent instances (e.g. Instance A -> Instance B) to share:
 *   - Committed M183 epochs, hash-chained ledger entries, and sealed Workbench
 *     experience snapshots (real CPU_LIVE warm continuity across instances)
 *   - Committed idempotency receipts (zero duplicate execution across instances)
 *   - Optimistic epoch fencing (split-brain rejection with zero partial writes)
 *   - Live token revocation across instances (zero CPU work on revoked tokens)
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  AGENT_ORCHESTRATOR_API_CONTRACT,
  createAgentOrchestratorApiRuntime,
  type AgentOrchestratorApiRuntime,
  type AgentPrincipal,
  type ApiAuditEntry,
} from "../agent-orchestrator-api";
import type {
  AtomicLedgerEntry,
  PersistedMetadataFile,
  PersistedSnapshotFile,
} from "../universal-failure-protocol";
import {
  CLOUD_PERSISTENCE_CONTRACT,
  CloudPersistenceError,
  type CloudPersistenceEvidenceBundle,
  type CloudPersistenceEvidencePayload,
} from "./contract";
import { PostgresOrchestratorCloudStore } from "./postgres-store";

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalize).join(",") + "]";
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalize(rec[k])).join(",") + "}";
}

function sha256Canonical(value: unknown): string {
  return crypto.createHash("sha256").update(canonicalize(value)).digest("hex");
}

function sanitizeTenantDirName(tenantId: string): string {
  const safe = tenantId.replace(/[^a-zA-Z0-9._-]/g, "_");
  const digest = crypto.createHash("sha256").update(tenantId).digest("hex").slice(0, 12);
  return safe.slice(0, 48) + "-" + digest;
}

export interface CloudOrchestratorInstanceConfig {
  readonly instanceId: string;
  readonly localCacheDir: string;
  readonly signingSecret: string | null;
  readonly cloudStore: PostgresOrchestratorCloudStore;
  readonly allowFaultInjection?: boolean;
  readonly repeats?: number;
  readonly defaultBudgetCostUnits?: number;
  readonly tenantBudgetCostUnits?: number;
  readonly maxFailoverAttempts?: number;
  readonly mismatchQuarantineThreshold?: number;
  readonly now?: () => number;
}

export interface CloudIntentExecutionOptions {
  /**
   * When true, skips the pre-request cloud epoch check so tests can
   * deterministically simulate two concurrent instances racing from the
   * same stale epoch N.
   */
  readonly skipPreHydrate?: boolean;
}

export class CloudOrchestratorInstance {
  readonly instanceId: string;
  readonly localCacheDir: string;
  readonly cloudStore: PostgresOrchestratorCloudStore;
  readonly apiRuntime: AgentOrchestratorApiRuntime;
  private readonly now: () => number;
  private readonly loadedEpochByTenant = new Map<string, number>();
  private readonly syncedLedgerLengthByTenant = new Map<string, number>();
  private readonly syncedApiAuditLengthByTenant = new Map<string, number>();
  private readonly knownRevokedTokenIds = new Set<string>();

  constructor(config: CloudOrchestratorInstanceConfig) {
    this.instanceId = config.instanceId;
    this.localCacheDir = config.localCacheDir;
    this.cloudStore = config.cloudStore;
    this.now = config.now ?? (() => Date.now());
    fs.mkdirSync(path.join(this.localCacheDir, "tenants"), { recursive: true });

    this.apiRuntime = createAgentOrchestratorApiRuntime({
      storeDir: this.localCacheDir,
      signingSecret: config.signingSecret,
      allowFaultInjection: config.allowFaultInjection ?? false,
      repeats: config.repeats,
      defaultBudgetCostUnits: config.defaultBudgetCostUnits,
      tenantBudgetCostUnits: config.tenantBudgetCostUnits,
      maxFailoverAttempts: config.maxFailoverAttempts,
      mismatchQuarantineThreshold: config.mismatchQuarantineThreshold,
      now: this.now,
    });
  }

  private tenantCacheDir(tenantId: string): string {
    return path.join(this.localCacheDir, "tenants", sanitizeTenantDirName(tenantId));
  }

  getLoadedEpoch(tenantId: string): number {
    return this.loadedEpochByTenant.get(tenantId) ?? 0;
  }

  async syncRevocationsFromCloud(): Promise<number> {
    const rows = await this.cloudStore.listRevokedTokens();
    let newlySynced = 0;
    for (const row of rows) {
      if (!this.knownRevokedTokenIds.has(row.token_id)) {
        this.knownRevokedTokenIds.add(row.token_id);
        const syncPrincipal: AgentPrincipal = {
          tokenId: "cloud-revocation-sync",
          agentId: row.revoked_by,
          tenantId: row.tenant_id,
          role: "ADMIN",
          scopes: ["orchestrator:identity:manage"],
          allowedFamilies: null,
          allowedWorkbenches: null,
          maxCostMsPerIntent: null,
          issuedAt: row.revoked_at,
          expiresAt: row.revoked_at,
          revoked: false,
        };
        this.apiRuntime.identity.revokeToken(syncPrincipal, row.token_id, row.reason);
        newlySynced += 1;
      }
    }
    return newlySynced;
  }

  async hydrateTenantFromCloud(tenantId: string, force = false): Promise<number> {
    const cloudEpoch = await this.cloudStore.getCommittedEpoch(tenantId);
    const localEpoch = this.loadedEpochByTenant.get(tenantId) ?? 0;
    if (!force && cloudEpoch === localEpoch && cloudEpoch > 0) {
      return localEpoch;
    }

    const hydrated = await this.cloudStore.hydrateTenant(tenantId);
    if (!hydrated.exists || !hydrated.metadata) {
      this.loadedEpochByTenant.set(tenantId, 0);
      this.syncedLedgerLengthByTenant.set(tenantId, 0);
      this.syncedApiAuditLengthByTenant.set(tenantId, 0);
      return 0;
    }

    const tenantDir = this.tenantCacheDir(tenantId);
    this.materializeHydratedState(
      tenantDir,
      hydrated.metadata,
      hydrated.ledgerEntries,
      hydrated.snapshots
    );

    // Clear any stale in-memory controller cache by resetting via fresh runtime store lookup.
    this.invalidateLocalControllerCache(tenantId);

    this.loadedEpochByTenant.set(tenantId, hydrated.committedEpoch);
    this.syncedLedgerLengthByTenant.set(tenantId, hydrated.ledgerEntries.length);
    this.syncedApiAuditLengthByTenant.set(tenantId, hydrated.apiAuditEntries.length);
    return hydrated.committedEpoch;
  }

  private materializeHydratedState(
    tenantDir: string,
    metadata: PersistedMetadataFile,
    ledgerEntries: readonly AtomicLedgerEntry[],
    snapshots: readonly PersistedSnapshotFile[]
  ): void {
    fs.rmSync(tenantDir, { recursive: true, force: true });
    const snapshotsDir = path.join(tenantDir, "snapshots");
    const committedPrevDir = path.join(snapshotsDir, ".committed-prev");
    fs.mkdirSync(committedPrevDir, { recursive: true });

    const ledgerContent =
      ledgerEntries.length === 0
        ? ""
        : ledgerEntries.map((entry) => JSON.stringify(entry)).join("\n") + "\n";
    fs.writeFileSync(path.join(tenantDir, "ledger.jsonl"), ledgerContent, "utf8");

    for (const snap of snapshots) {
      const serialized = JSON.stringify(snap, null, 2) + "\n";
      fs.writeFileSync(path.join(snapshotsDir, snap.workbenchId + ".json"), serialized, "utf8");
      fs.writeFileSync(path.join(committedPrevDir, snap.workbenchId + ".json"), serialized, "utf8");
    }

    fs.writeFileSync(
      path.join(tenantDir, "metadata.json"),
      JSON.stringify(metadata, null, 2) + "\n",
      "utf8"
    );
  }

  private invalidateLocalControllerCache(tenantId: string): void {
    // M184's FilesystemOrchestratorRuntimeStore keeps a private controllers Map.
    // Rebuilding the local store handle only when re-hydrating ensures the controller
    // re-opens directly from the newly materialized tenant cache directory.
    const storeRef = this.apiRuntime.store as unknown as {
      controllers?: Map<string, unknown>;
    };
    if (storeRef.controllers instanceof Map) {
      storeRef.controllers.delete(tenantId);
    }
  }

  private readLocalTenantArtifacts(tenantId: string): {
    readonly metadata: PersistedMetadataFile;
    readonly ledgerEntries: readonly AtomicLedgerEntry[];
    readonly snapshots: readonly PersistedSnapshotFile[];
  } | null {
    const tenantDir = this.tenantCacheDir(tenantId);
    const metaPath = path.join(tenantDir, "metadata.json");
    if (!fs.existsSync(metaPath)) return null;

    const metadata = JSON.parse(fs.readFileSync(metaPath, "utf8")) as PersistedMetadataFile;
    const ledgerPath = path.join(tenantDir, "ledger.jsonl");
    const ledgerEntries: AtomicLedgerEntry[] = [];
    if (fs.existsSync(ledgerPath)) {
      const raw = fs.readFileSync(ledgerPath, "utf8");
      const lines = raw.split("\n").filter((line) => line.trim().length > 0);
      for (const line of lines) {
        ledgerEntries.push(JSON.parse(line) as AtomicLedgerEntry);
      }
    }

    const snapshots: PersistedSnapshotFile[] = [];
    const snapshotsDir = path.join(tenantDir, "snapshots");
    for (const wbId of Object.keys(metadata.snapshotSeals).sort()) {
      const snapPath = path.join(snapshotsDir, wbId + ".json");
      if (fs.existsSync(snapPath)) {
        snapshots.push(JSON.parse(fs.readFileSync(snapPath, "utf8")) as PersistedSnapshotFile);
      }
    }

    return { metadata, ledgerEntries, snapshots };
  }

  private extractBearerTenant(request: Request): string | null {
    const verified = this.apiRuntime.identity.verifyBearerHeader(
      request.headers.get("authorization")
    );
    return verified.ok ? verified.principal.tenantId : null;
  }

  private tenantApiAuditEntries(tenantId: string): readonly ApiAuditEntry[] {
    return this.apiRuntime.getAuditLog().filter((entry) => entry.tenantId === tenantId);
  }

  async handlePostIntent(
    request: Request,
    options: CloudIntentExecutionOptions = {}
  ): Promise<NextResponse> {
    try {
      await this.syncRevocationsFromCloud();
    } catch (err) {
      return this.cloudErrorToResponse(err);
    }

    const tenantId = this.extractBearerTenant(request);
    if (tenantId && !options.skipPreHydrate) {
      try {
        await this.hydrateTenantFromCloud(tenantId);
      } catch (err) {
        return this.cloudErrorToResponse(err);
      }
    }

    const expectedEpoch = tenantId ? this.getLoadedEpoch(tenantId) : 0;
    const response = await this.apiRuntime.handlePostIntent(request);

    if (tenantId) {
      const artifacts = this.readLocalTenantArtifacts(tenantId);
      if (artifacts && artifacts.metadata.committedEpoch > expectedEpoch) {
        try {
          const prevLedgerLen = this.syncedLedgerLengthByTenant.get(tenantId) ?? 0;
          const prevAuditLen = this.syncedApiAuditLengthByTenant.get(tenantId) ?? 0;
          const tenantAudits = this.tenantApiAuditEntries(tenantId);
          const commitRes = await this.cloudStore.commitTenantEpoch({
            tenantId,
            expectedEpoch,
            metadata: artifacts.metadata,
            ledgerEntries: artifacts.ledgerEntries,
            snapshots: artifacts.snapshots,
            apiAuditEntries: tenantAudits,
            previousLedgerLength: prevLedgerLen,
            previousApiAuditLength: prevAuditLen,
            committedAtIso: new Date(this.now()).toISOString(),
          });
          this.loadedEpochByTenant.set(tenantId, commitRes.committedEpoch);
          this.syncedLedgerLengthByTenant.set(tenantId, artifacts.ledgerEntries.length);
          this.syncedApiAuditLengthByTenant.set(tenantId, tenantAudits.length);
        } catch (err) {
          // Discard uncommitted local cache state so the instance cleanly re-hydrates
          // from the authoritative Postgres epoch on its next request.
          this.invalidateLocalControllerCache(tenantId);
          fs.rmSync(this.tenantCacheDir(tenantId), { recursive: true, force: true });
          this.loadedEpochByTenant.set(tenantId, 0);
          return this.cloudErrorToResponse(err);
        }
      }
    }

    return response;
  }

  async handlePostRevokeIdentity(request: Request): Promise<NextResponse> {
    try {
      await this.syncRevocationsFromCloud();
    } catch (err) {
      return this.cloudErrorToResponse(err);
    }

    const authCheck = this.apiRuntime.identity.verifyBearerHeader(
      request.headers.get("authorization")
    );
    const cloned = request.clone();
    let parsedTokenId: string | null = null;
    let parsedReason = "Revoked via agent orchestrator API";
    try {
      const body = (await cloned.json()) as Record<string, unknown>;
      if (typeof body.tokenId === "string" && body.tokenId.trim().length > 0) {
        parsedTokenId = body.tokenId.trim();
      }
      if (typeof body.reason === "string" && body.reason.trim().length > 0) {
        parsedReason = body.reason.trim();
      }
    } catch {
      // Let M184 handler return 400 BAD_REQUEST.
    }

    const response = await this.apiRuntime.handlePostRevokeIdentity(request);
    if (response.status === 200 && authCheck.ok && parsedTokenId) {
      await this.cloudStore.persistRevokedToken({
        tokenId: parsedTokenId,
        tenantId: authCheck.principal.tenantId,
        revokedBy: authCheck.principal.agentId,
        reason: parsedReason,
        revokedAtIso: new Date(this.now()).toISOString(),
      });
      this.knownRevokedTokenIds.add(parsedTokenId);
    }
    return response;
  }

  async handleGetWorkbenches(request: Request): Promise<NextResponse> {
    try {
      await this.syncRevocationsFromCloud();
      const tenantId = this.extractBearerTenant(request);
      if (tenantId) {
        await this.hydrateTenantFromCloud(tenantId);
      }
    } catch (err) {
      return this.cloudErrorToResponse(err);
    }
    return this.apiRuntime.handleGetWorkbenches(request);
  }

  async handleGetEvidence(request: Request): Promise<NextResponse> {
    try {
      await this.syncRevocationsFromCloud();
      const tenantId = this.extractBearerTenant(request);
      if (tenantId) {
        await this.hydrateTenantFromCloud(tenantId);
      }
    } catch (err) {
      return this.cloudErrorToResponse(err);
    }
    return this.apiRuntime.handleGetEvidence(request);
  }

  async handlePostRecoverWorkbench(request: Request, workbenchId: string): Promise<NextResponse> {
    try {
      await this.syncRevocationsFromCloud();
      const tenantId = this.extractBearerTenant(request);
      if (tenantId) {
        await this.hydrateTenantFromCloud(tenantId);
      }
    } catch (err) {
      return this.cloudErrorToResponse(err);
    }

    const tenantId = this.extractBearerTenant(request);
    const expectedEpoch = tenantId ? this.getLoadedEpoch(tenantId) : 0;
    const response = await this.apiRuntime.handlePostRecoverWorkbench(request, workbenchId);

    if (tenantId) {
      const artifacts = this.readLocalTenantArtifacts(tenantId);
      if (artifacts && artifacts.metadata.committedEpoch > expectedEpoch) {
        try {
          const prevLedgerLen = this.syncedLedgerLengthByTenant.get(tenantId) ?? 0;
          const prevAuditLen = this.syncedApiAuditLengthByTenant.get(tenantId) ?? 0;
          const tenantAudits = this.tenantApiAuditEntries(tenantId);
          const commitRes = await this.cloudStore.commitTenantEpoch({
            tenantId,
            expectedEpoch,
            metadata: artifacts.metadata,
            ledgerEntries: artifacts.ledgerEntries,
            snapshots: artifacts.snapshots,
            apiAuditEntries: tenantAudits,
            previousLedgerLength: prevLedgerLen,
            previousApiAuditLength: prevAuditLen,
            committedAtIso: new Date(this.now()).toISOString(),
          });
          this.loadedEpochByTenant.set(tenantId, commitRes.committedEpoch);
          this.syncedLedgerLengthByTenant.set(tenantId, artifacts.ledgerEntries.length);
          this.syncedApiAuditLengthByTenant.set(tenantId, tenantAudits.length);
        } catch (err) {
          this.invalidateLocalControllerCache(tenantId);
          fs.rmSync(this.tenantCacheDir(tenantId), { recursive: true, force: true });
          this.loadedEpochByTenant.set(tenantId, 0);
          return this.cloudErrorToResponse(err);
        }
      }
    }

    return response;
  }

  private cloudErrorToResponse(err: unknown): NextResponse {
    if (err instanceof CloudPersistenceError) {
      const status = err.code === "CONCURRENCY_EPOCH_CONFLICT" ? 409 : 503;
      return NextResponse.json(
        {
          ok: false,
          contract: CLOUD_PERSISTENCE_CONTRACT,
          apiContract: AGENT_ORCHESTRATOR_API_CONTRACT,
          error: {
            code: err.code,
            message: err.message,
            detail: err.detail,
          },
        },
        {
          status,
          headers: {
            "Cache-Control": "no-store",
            "X-Aethel-Contract": CLOUD_PERSISTENCE_CONTRACT,
          },
        }
      );
    }
    const message = err instanceof Error ? err.message : "Unexpected cloud persistence error";
    return NextResponse.json(
      {
        ok: false,
        contract: CLOUD_PERSISTENCE_CONTRACT,
        error: {
          code: "DB_TRANSACTION_FAILED",
          message,
        },
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
          "X-Aethel-Contract": CLOUD_PERSISTENCE_CONTRACT,
        },
      }
    );
  }
}

export function sealCloudEvidenceBundle(
  payload: CloudPersistenceEvidencePayload
): CloudPersistenceEvidenceBundle {
  return Object.freeze({
    ...payload,
    bundleSha256: sha256Canonical(payload),
  });
}

export function verifyCloudEvidenceBundleSeal(bundle: CloudPersistenceEvidenceBundle): boolean {
  const { bundleSha256, ...payload } = bundle;
  return sha256Canonical(payload) === bundleSha256;
}
