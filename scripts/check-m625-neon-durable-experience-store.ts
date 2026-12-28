/**
 * M625 verification suite: DurableTenantExperienceStore (Neon SQL adapter via deterministic emulator + non-ephemeral file adapter).
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import {
  FileDurableTenantExperienceStore,
  InMemoryTenantExperienceSqlEmulator,
  NeonDurableTenantExperienceStore,
  removeDurableTestRoot,
  type DurableTenantExperienceStore,
} from "../src/lib/enterprise-runtime/m625-neon-durable-experience-store";

const ROOT = path.resolve(__dirname, "..");
const BASE = path.join(ROOT, ".aethel", "enterprise-runtime-check");

async function exercise(store: DurableTenantExperienceStore, label: string): Promise<string> {
  await store.ensureSchema();
  const t = "tenant-alpha";
  const w1 = await store.put({ actingTenantId: t, tenantId: t, recordKey: "plan.a", payload: { route: [1, 2, 3], cost: 42 }, expectedVersion: 0, idempotencyKey: "idem-a-1" });
  assert.equal(w1.outcome, "WRITTEN", label + " first write");
  assert.equal(w1.record.version, 1);
  const replay = await store.put({ actingTenantId: t, tenantId: t, recordKey: "plan.a", payload: { cost: 42, route: [1, 2, 3] }, expectedVersion: 0, idempotencyKey: "idem-a-1" });
  assert.equal(replay.outcome, "IDEMPOTENT_REPLAY", label + " idempotent replay");
  assert.equal(replay.record.recordSha256, w1.record.recordSha256);
  await assert.rejects(
    store.put({ actingTenantId: t, tenantId: t, recordKey: "plan.a", payload: { route: [9] }, expectedVersion: 0, idempotencyKey: "idem-a-stale" }),
    /VERSION_CONFLICT/,
    label + " stale expectedVersion rejected",
  );
  await assert.rejects(
    store.put({ actingTenantId: t, tenantId: t, recordKey: "plan.b", payload: { other: true }, expectedVersion: 0, idempotencyKey: "idem-a-1" }),
    /IDEMPOTENCY_KEY_REUSED/,
    label + " idempotency key reuse rejected",
  );
  const w2 = await store.put({ actingTenantId: t, tenantId: t, recordKey: "plan.a", payload: { route: [1, 4], cost: 40 }, expectedVersion: 1, idempotencyKey: "idem-a-2" });
  assert.equal(w2.record.version, 2);
  await store.put({ actingTenantId: t, tenantId: t, recordKey: "plan.b", payload: { b: 1 }, expectedVersion: 0, idempotencyKey: "idem-b-1" });
  const got = await store.get(t, t, "plan.a");
  assert.ok(got);
  assert.equal(got.recordSha256, w2.record.recordSha256);
  const listed = await store.list(t, t);
  assert.deepEqual(listed.map((r) => r.recordKey), ["plan.a", "plan.b"]);
  await assert.rejects(store.get("tenant-beta", t, "plan.a"), /CROSS_TENANT_DENIED/);
  await assert.rejects(store.list("tenant-beta", t), /CROSS_TENANT_DENIED/);
  await assert.rejects(store.put({ actingTenantId: "tenant-beta", tenantId: t, recordKey: "plan.c", payload: {}, expectedVersion: 0, idempotencyKey: "idem-x" }), /CROSS_TENANT_DENIED/);
  const beta = await store.list("tenant-beta", "tenant-beta");
  assert.equal(beta.length, 0, label + " other tenant sees nothing");
  const integrity = await store.verifyIntegrity(t, t);
  assert.equal(integrity.ok, true, label + " integrity " + integrity.failures.join(","));
  console.log("  " + label + ": records=" + integrity.recordsChecked + " audit=" + integrity.auditEntriesChecked + " tenantStateSha256=" + integrity.tenantStateSha256);
  return integrity.tenantStateSha256;
}

async function main(): Promise<void> {
  const fileRoot = mkdtempSync(path.join(BASE + path.sep, "m625-").replace(/m625-$/, "") + "m625-");
  try {
    const fileStore = new FileDurableTenantExperienceStore(fileRoot);
    const fileState = await exercise(fileStore, "durable-file");
    await fileStore.close();
    const reopened = new FileDurableTenantExperienceStore(fileRoot);
    const after = await reopened.verifyIntegrity("tenant-alpha", "tenant-alpha");
    assert.equal(after.tenantStateSha256, fileState, "file adapter survives reopen bit-exact");
    await reopened.close();

    for (const bad of ["/tmp/aethel-m625", "/var/tmp/aethel-m625"]) {
      assert.throws(() => new FileDurableTenantExperienceStore(bad), /STORAGE_ROOT_EPHEMERAL/, bad + " rejected");
    }
    assert.throws(() => new FileDurableTenantExperienceStore("relative/store"), /STORAGE_ROOT_RELATIVE/);

    const emulator = new InMemoryTenantExperienceSqlEmulator();
    const neon = new NeonDurableTenantExperienceStore(emulator);
    const neonState = await exercise(neon, "neon-sql-emulator");
    assert.equal(neonState, fileState, "Neon adapter and file adapter produce identical tenant state digest");
    const bootstrapsBefore = emulator.schemaBootstraps;
    await neon.ensureSchema();
    assert.equal(emulator.schemaBootstraps, bootstrapsBefore, "ensureSchema is single-flight");
    assert.ok(emulator.executedSql.some((s) => s.startsWith("CREATE TABLE IF NOT EXISTS aethel_tenant_experience_records")));
    assert.ok(emulator.executedSql.some((s) => s.startsWith("CREATE TABLE IF NOT EXISTS aethel_tenant_experience_audit")));

    // Tamper: flip payload in the emulator row; integrity must fail closed.
    const row = emulator.records.get("tenant-alpha\u0000plan.b".replace("\\u0000", "\u0000"));
    assert.ok(row);
    row.payload_json = { b: 2 };
    const tampered = await neon.verifyIntegrity("tenant-alpha", "tenant-alpha");
    assert.equal(tampered.ok, false, "tampered Neon row detected");

    // Fail-closed DATABASE_URL handling; never echo the value.
    for (const bad of [undefined, "", "not-a-url", "mysql://u:p@h/db"]) {
      await assert.rejects(NeonDurableTenantExperienceStore.fromDatabaseUrl(bad), (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        assert.match(msg, /DATABASE_URL_INVALID/);
        if (typeof bad === "string" && bad.length > 0) assert.equal(msg.includes(bad), false, "connection string omitted");
        return true;
      });
    }
    console.log("M625 PASS: DurableTenantExperienceStore file + Neon adapters verified");
  } finally {
    rmSync(fileRoot, { recursive: true, force: true });
    removeDurableTestRoot(fileRoot);
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
