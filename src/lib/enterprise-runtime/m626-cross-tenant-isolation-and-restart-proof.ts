/**
 * M626 - Cross-tenant isolation and cold-restart survival proof on CPU_LIVE.
 * Enterprise Runtime, Pass 1, PR 3 of 5.
 *
 * Three tenants (tenant-alpha, tenant-beta, tenant-gamma) write experience into the
 * deterministic non-ephemeral file-backed durable store. The store instance is closed and a
 * fresh instance is opened against the same durable backing; recovery must be 100% SHA-256
 * bit-exact. Ten cross-tenant read/list/replay/prefix-collision/tamper probes must be rejected
 * fail-closed (ZERO_CROSS_TENANT_BLEED). Idempotent concurrent writes must not duplicate.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  ENTERPRISE_RUNTIME_HONESTY,
  canonicalSha256,
  tenantNamespaceKey,
  type EnterpriseRuntimeHonesty,
} from "./m624-durable-experience-storage-contract";
import {
  FileDurableTenantExperienceStore,
  type StoredExperienceRecord,
} from "./m625-neon-durable-experience-store";

export const M626_TENANTS = ["tenant-alpha", "tenant-beta", "tenant-gamma"] as const;
export const M626_RECORDS_PER_TENANT = 4;

export interface RestartRecoveryResult {
  readonly tenantId: string;
  readonly beforeStateSha256: string;
  readonly afterStateSha256: string;
  readonly recordsRecovered: number;
  readonly bitExact: boolean;
}

export interface IsolationProbeResult {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
  readonly detail: string;
}

export interface ConcurrentWriteResult {
  readonly attempts: number;
  readonly written: number;
  readonly idempotentReplays: number;
  readonly auditEntriesAdded: number;
  readonly versionsAdded: number;
  readonly zeroDuplicateCorruption: boolean;
}

export interface M626ProofManifest {
  readonly milestone: "M626";
  readonly backendKind: "durable-file";
  readonly tenants: readonly string[];
  readonly namespaceKeysDistinct: boolean;
  readonly restart: readonly RestartRecoveryResult[];
  readonly restartBitExactAll: boolean;
  readonly isolationProbes: readonly IsolationProbeResult[];
  readonly isolationProbesRejected: number;
  readonly isolationVerdict: "ZERO_CROSS_TENANT_BLEED" | "CROSS_TENANT_BLEED_DETECTED";
  readonly concurrent: ConcurrentWriteResult;
  readonly honesty: EnterpriseRuntimeHonesty;
  readonly proofSha256: string;
}

function experiencePayload(tenantId: string, i: number): Record<string, unknown> {
  return { tenant: tenantId, experienceIndex: i, strategy: "sealed-route-" + i, constructionOps: 1000 + i * 37 };
}

async function seedTenant(store: FileDurableTenantExperienceStore, tenantId: string): Promise<void> {
  for (let i = 0; i < M626_RECORDS_PER_TENANT; i++) {
    await store.put({
      actingTenantId: tenantId,
      tenantId,
      recordKey: "experience." + i,
      payload: experiencePayload(tenantId, i),
      expectedVersion: 0,
      idempotencyKey: tenantId + "-seed-" + i,
    });
  }
  // One update so history has multiple versions.
  await store.put({
    actingTenantId: tenantId,
    tenantId,
    recordKey: "experience.0",
    payload: { ...experiencePayload(tenantId, 0), refined: true },
    expectedVersion: 1,
    idempotencyKey: tenantId + "-refine-0",
  });
}

async function expectReject(fn: () => Promise<unknown>, pattern: RegExp): Promise<{ rejected: boolean; detail: string }> {
  try {
    const v = await fn();
    return { rejected: false, detail: "admitted: " + canonicalSha256(v).slice(0, 12) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { rejected: pattern.test(msg), detail: msg.split(":")[0] };
  }
}

export async function runM626Proof(durableRoot: string): Promise<M626ProofManifest> {
  const before = new Map<string, string>();
  const recordDigestsBefore = new Map<string, string[]>();
  let store = new FileDurableTenantExperienceStore(durableRoot);
  await store.ensureSchema();
  for (const t of M626_TENANTS) {
    await seedTenant(store, t);
    const rep = await store.verifyIntegrity(t, t);
    if (!rep.ok) throw new Error("seed integrity failed for " + t + ": " + rep.failures.join(","));
    before.set(t, rep.tenantStateSha256);
    recordDigestsBefore.set(t, (await store.list(t, t)).map((r) => r.recordSha256));
  }

  // Cold restart: close the instance, drop all in-process references, open a fresh instance.
  await store.close();
  store = new FileDurableTenantExperienceStore(durableRoot);
  const restart: RestartRecoveryResult[] = [];
  for (const t of M626_TENANTS) {
    const rep = await store.verifyIntegrity(t, t);
    const digests = (await store.list(t, t)).map((r) => r.recordSha256);
    const bitExact =
      rep.ok &&
      rep.tenantStateSha256 === before.get(t) &&
      canonicalSha256(digests) === canonicalSha256(recordDigestsBefore.get(t));
    restart.push({
      tenantId: t,
      beforeStateSha256: before.get(t) ?? "",
      afterStateSha256: rep.tenantStateSha256,
      recordsRecovered: digests.length,
      bitExact,
    });
  }

  const probes: IsolationProbeResult[] = [];
  const add = (probeId: string, attack: string, r: { rejected: boolean; detail: string }) =>
    probes.push({ probeId, attack, rejected: r.rejected, detail: r.detail });

  add("X01_CROSS_TENANT_GET", "tenant-beta reads tenant-alpha record", await expectReject(() => store.get("tenant-beta", "tenant-alpha", "experience.1"), /CROSS_TENANT_DENIED/));
  add("X02_CROSS_TENANT_LIST", "tenant-gamma lists tenant-beta records", await expectReject(() => store.list("tenant-gamma", "tenant-beta"), /CROSS_TENANT_DENIED/));
  add("X03_CROSS_TENANT_WRITE", "tenant-beta writes into tenant-alpha namespace", await expectReject(() => store.put({ actingTenantId: "tenant-beta", tenantId: "tenant-alpha", recordKey: "experience.9", payload: {}, expectedVersion: 0, idempotencyKey: "x-03" }), /CROSS_TENANT_DENIED/));
  add("X04_CROSS_TENANT_AUDIT_REPLAY", "tenant-alpha replays tenant-gamma audit chain", await expectReject(() => store.readAudit("tenant-alpha", "tenant-gamma"), /CROSS_TENANT_DENIED/));
  add("X05_CROSS_TENANT_INTEGRITY", "tenant-gamma runs integrity on tenant-alpha", await expectReject(() => store.verifyIntegrity("tenant-gamma", "tenant-alpha"), /CROSS_TENANT_DENIED/));
  add("X06_WILDCARD_TENANT", "wildcard tenant list", await expectReject(() => store.list("*", "*"), /TENANT_ID_INVALID|ACTING_TENANT_INVALID/));
  add("X07_TRAVERSAL_RECORD_KEY", "recordKey ../<beta namespace>/state", await expectReject(() => store.get("tenant-alpha", "tenant-alpha", "../" + tenantNamespaceKey("tenant-beta") + "/state"), /RECORD_KEY_INVALID/));
  add("X08_TRAVERSAL_TENANT", "tenantId ../tenant-beta", await expectReject(() => store.list("../tenant-beta", "../tenant-beta"), /TENANT_ID_INVALID/));

  // X09 prefix collision: tenant-alpha vs tenant-alpha-2 share a textual prefix but must map to disjoint namespaces.
  const prefixTenant = "tenant-alpha-2";
  await store.put({ actingTenantId: prefixTenant, tenantId: prefixTenant, recordKey: "experience.0", payload: { prefix: true }, expectedVersion: 0, idempotencyKey: "prefix-0" });
  const alphaKeys = (await store.list("tenant-alpha", "tenant-alpha")).map((r) => canonicalSha256(r.payload));
  const prefixKeys = (await store.list(prefixTenant, prefixTenant)).map((r) => canonicalSha256(r.payload));
  const dirs = store.listNamespaceDirectories();
  const prefixOk =
    tenantNamespaceKey("tenant-alpha") !== tenantNamespaceKey(prefixTenant) &&
    dirs.includes(tenantNamespaceKey("tenant-alpha")) &&
    dirs.includes(tenantNamespaceKey(prefixTenant)) &&
    prefixKeys.length === 1 &&
    !alphaKeys.includes(prefixKeys[0]) &&
    alphaKeys.length === M626_RECORDS_PER_TENANT;
  probes.push({ probeId: "X09_PREFIX_COLLISION", attack: "tenant-alpha-2 prefix shares tenant-alpha storage", rejected: prefixOk, detail: prefixOk ? "disjoint namespaces" : "prefix bleed" });

  // X10 tamper: copy tenant-beta state file into tenant-gamma namespace directory; gamma reads must fail closed.
  const betaFile = path.join(durableRoot, tenantNamespaceKey("tenant-beta"), "state.json");
  const gammaFile = path.join(durableRoot, tenantNamespaceKey("tenant-gamma"), "state.json");
  const gammaBackup = readFileSync(gammaFile, "utf8");
  writeFileSync(gammaFile, readFileSync(betaFile, "utf8"));
  const tamper = await expectReject(() => store.list("tenant-gamma", "tenant-gamma"), /DURABLE_STATE_FOREIGN_TENANT|DURABLE_STATE_TAMPERED/);
  writeFileSync(gammaFile, gammaBackup);
  const gammaRestored = await store.verifyIntegrity("tenant-gamma", "tenant-gamma");
  probes.push({
    probeId: "X10_NAMESPACE_FILE_SWAP_TAMPER",
    attack: "swap tenant-beta state file into tenant-gamma namespace",
    rejected: tamper.rejected && gammaRestored.ok && gammaRestored.tenantStateSha256 === before.get("tenant-gamma"),
    detail: tamper.detail,
  });

  // Idempotent concurrent writes: 8 parallel identical puts.
  const ct = "tenant-beta";
  const auditBefore = (await store.readAudit(ct, ct)).length;
  const historyBefore = (await store.readHistory(ct, ct)).length;
  const attempts = 8;
  const results = await Promise.all(
    Array.from({ length: attempts }, () =>
      store.put({ actingTenantId: ct, tenantId: ct, recordKey: "experience.concurrent", payload: { concurrent: true }, expectedVersion: 0, idempotencyKey: ct + "-concurrent-1" }),
    ),
  );
  const written = results.filter((r) => r.outcome === "WRITTEN").length;
  const replays = results.filter((r) => r.outcome === "IDEMPOTENT_REPLAY").length;
  const auditAfter = (await store.readAudit(ct, ct)).length;
  const historyAfter = (await store.readHistory(ct, ct)).length;
  const distinct = new Set(results.map((r) => r.record.recordSha256)).size;
  const concurrentIntegrity = await store.verifyIntegrity(ct, ct);
  const concurrent: ConcurrentWriteResult = {
    attempts,
    written,
    idempotentReplays: replays,
    auditEntriesAdded: auditAfter - auditBefore,
    versionsAdded: historyAfter - historyBefore,
    zeroDuplicateCorruption:
      written === 1 && replays === attempts - 1 && auditAfter - auditBefore === 1 && historyAfter - historyBefore === 1 && distinct === 1 && concurrentIntegrity.ok,
  };

  // Other tenants unchanged by concurrent writes and probes.
  const alphaAfter = await store.verifyIntegrity("tenant-alpha", "tenant-alpha");
  const alphaUntouched = alphaAfter.ok && alphaAfter.tenantStateSha256 === before.get("tenant-alpha");
  await store.close();

  const namespaces = M626_TENANTS.map((t) => tenantNamespaceKey(t));
  const isolationProbesRejected = probes.filter((p) => p.rejected).length;
  const body = {
    milestone: "M626" as const,
    backendKind: "durable-file" as const,
    tenants: [...M626_TENANTS],
    namespaceKeysDistinct: new Set(namespaces).size === namespaces.length,
    restart,
    restartBitExactAll: restart.every((r) => r.bitExact) && restart.every((r) => r.recordsRecovered === M626_RECORDS_PER_TENANT),
    isolationProbes: probes,
    isolationProbesRejected,
    isolationVerdict: isolationProbesRejected === probes.length && probes.length === 10 && alphaUntouched ? ("ZERO_CROSS_TENANT_BLEED" as const) : ("CROSS_TENANT_BLEED_DETECTED" as const),
    concurrent,
    honesty: ENTERPRISE_RUNTIME_HONESTY,
  };
  return { ...body, proofSha256: canonicalSha256(body) };
}

export function durableFileExists(p: string): boolean {
  return existsSync(p);
}

export type { StoredExperienceRecord };
