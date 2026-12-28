/**
 * M639 verification suite: Vercel durable experience bridge.
 * Offline only. The Neon pool is replaced in process by an in-memory table emulator.
 */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import type { Pool } from "pg";
import type { ExperienceRecord } from "../src/core/interfaces";
import type { ExperienceRecord as RecordLike } from "../src/core/experience-schema";
import { HFMemory, type MemoryResult } from "../src/core/hf-memory";
import { poolFor } from "../src/core/neon-db";
import { resolveStorageBackend } from "../src/core/storage-provider";
import { TENANT_ID_PATTERN } from "../src/core/tenant-auth";
import {
  isEphemeralRoot, M639_CONTRACT, M639_FOUNDER_NAMESPACE, openExperienceMemory, resolveExperienceBridge,
} from "../src/lib/enterprise-runtime/m639-vercel-durable-experience-bridge";
import { emitTrainingRecord } from "../src/lib/huggingface";
import { readDurableOperationalState, readOperationalState, SelfFromHF, computeBFromHF } from "../src/lib/hf-outcome-adapter";
import { Self, computeB } from "../src/lib/outcomes";
import { GET as getFlywheel } from "../src/app/api/flywheel/route";
import { GET as getSelf, POST as postSelf } from "../src/app/api/self/route";
import { POST as postAB } from "../src/app/api/ab/route";
import { POST as postMemory } from "../src/app/api/memory/route";

const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "src/lib/enterprise-runtime/m639-vercel-durable-experience-bridge.ts",
  "scripts/check-m639-vercel-durable-experience-bridge.ts",
];
const ENV_KEYS = [
  "VERCEL", "VERCEL_ENV", "VERCEL_GIT_COMMIT_SHA", "SHIYAN_STORAGE_BACKEND", "SHIYAN_STORAGE_URL",
  "SHIYAN_DATABASE_URL", "AETHEL_HF_MEMORY_ROOT", "AETHEL_TENANT_KEYS", "LEVEL4_WRITE_TOKEN",
];
const SECRET = "m639-offline-secret";
const NEON_URL = "postgresql://shiyan_app:" + SECRET + "@m639.example.invalid/neondb?sslmode=require";

function setEnv(values: Record<string, string>): void {
  for (const key of ENV_KEYS) delete process.env[key];
  for (const [key, value] of Object.entries(values)) process.env[key] = value;
}

const fixture = (id: string, overrides: Partial<ExperienceRecord> = {}): ExperienceRecord => ({
  experience_id: id, repo: "offline/check", commit_sha: "fixture-only",
  goal: "Verify durable experience bridging", baseline: "error=1",
  action: "Inspect an observed boundary", predicted_outcome: "error=0.5", observed_outcome: "error=0.4",
  delta_e: 0.6, metrics: { error: 0.4 }, verification: { replay_verdict: "PASS", verifier_version: "offline-check-only" },
  metamorphic: { seed: 42, transformation: "bounded perturbation", expected_relation: "anchor preserved", result: "PASS", converged: true },
  provenance: { source: "external-observation-fixture", run_id: id, timestamp: "2026-11-06T20:00:00Z" },
  reuse_eligibility: true, z_next_action: "Review the observed boundary before the next measurement", revision: 1,
  ...overrides,
});

const post = (url: string, body: unknown) => new NextRequest("http://localhost" + url, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

let fsHits = 0;
const proto = HFMemory.prototype;
const original = { readExperience: proto.readExperience, listExperiences: proto.listExperiences, writeExperience: proto.writeExperience };
proto.readExperience = function (id) { fsHits += 1; return original.readExperience.call(this, id); };
proto.listExperiences = function () { fsHits += 1; return original.listExperiences.call(this); };
proto.writeExperience = function <T extends RecordLike>(this: HFMemory, record: T): MemoryResult<T> {
  fsHits += 1;
  return original.writeExperience.call(this, record) as MemoryResult<T>;
};

const logs: string[] = [];
const consoleLog = console.log;
const consoleError = console.error;
async function quiet<T>(fn: () => Promise<T>): Promise<T> {
  console.log = (...args: unknown[]) => { logs.push(args.map(String).join(" ")); };
  console.error = (...args: unknown[]) => { logs.push(args.map(String).join(" ")); };
  try { return await fn(); } finally { console.log = consoleLog; console.error = consoleError; }
}

function assertClosed(value: object): void {
  const v = value as Record<string, unknown>;
  assert.equal(v.ok, false);
  assert.equal(v.status, 503);
  assert.equal(v.code, "STORAGE_NOT_CONFIGURED");
  assert.equal(v.backend, "unconfigured");
  assert.equal(typeof v.error, "string");
  assert.equal(JSON.stringify(v).includes(SECRET), false);
}

async function assertAllClosed(): Promise<void> {
  fsHits = 0;
  await quiet(async () => {
    const responses = [
      await getFlywheel(),
      await getSelf(),
      await postSelf(post("/api/self", { outcomes: [] })),
      await postAB(post("/api/ab", { actor: "A", action: "PROPOSE", outcomes: [] })),
      await postMemory(post("/api/memory", { kind: "training", record: { clusterId: "c1", domain: "check", input: "text" } })),
    ];
    for (const response of responses) {
      assert.equal(response.status, 503);
      const body = await response.json() as { ok: boolean; code: string; error: string };
      assert.equal(body.ok, false);
      assert.equal(body.code, "STORAGE_NOT_CONFIGURED");
      assert.ok(body.error.length > 0);
    }
    assertClosed(resolveExperienceBridge());
    assertClosed(await openExperienceMemory());
    assertClosed(await emitTrainingRecord(fixture("closed-1")));
    assertClosed(await emitTrainingRecord(fixture("closed-2"), new HFMemory()));
    assertClosed(readOperationalState([]));
    assertClosed(readOperationalState([], new HFMemory()));
    assertClosed(await readDurableOperationalState([]));
    assert.deepEqual(SelfFromHF([]), Self([]));
    assert.deepEqual(computeBFromHF([]), computeB([]));
  });
  assert.equal(fsHits, 0, "no filesystem memory access when fail-closed");
}

type Row = { tenant_id: string; experience_id: string; record_json: string; content_sha256: string; proof_timestamp: Date };

function emulateNeon(pool: Pool): Row[] {
  const table: Row[] = [];
  const query = async (sql: string, params: unknown[] = []) => {
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [], rowCount: 0 };
    if (sql.startsWith("INSERT INTO shiyan.experiences")) {
      const [tenant_id, experience_id, record_json, content_sha256, ts] = params.map(String);
      if (table.some((r) => r.tenant_id === tenant_id && r.experience_id === experience_id)) return { rows: [], rowCount: 0 };
      table.push({ tenant_id, experience_id, record_json, content_sha256, proof_timestamp: new Date(ts) });
      return { rows: [{ experience_id }], rowCount: 1 };
    }
    if (sql.includes("FROM shiyan.experiences WHERE tenant_id = $1 AND experience_id = $2")) {
      const rows = table.filter((r) => r.tenant_id === params[0] && r.experience_id === params[1]);
      return { rows, rowCount: rows.length };
    }
    if (sql.includes("FROM shiyan.experiences WHERE tenant_id = $1 ORDER BY experience_id")) {
      const rows = table.filter((r) => r.tenant_id === params[0]).sort((a, b) => a.experience_id.localeCompare(b.experience_id));
      return { rows, rowCount: rows.length };
    }
    throw new Error("unexpected SQL");
  };
  Object.assign(pool, {
    query,
    connect: async () => ({ query, release: () => undefined }),
  });
  return table;
}

async function main(): Promise<void> {
  const prior = new Map(ENV_KEYS.map((k) => [k, process.env[k]]));
  const tempBase = mkdtempSync(path.join(tmpdir(), "m639-"));
  const tempRoot = path.join(tempBase, "hf-memory");
  mkdirSync(path.join(ROOT, ".aethel", "hf-memory"), { recursive: true });
  const localRoot = mkdtempSync(path.join(ROOT, ".aethel", "hf-memory", "m639-check-"));
  let pool: Pool | undefined;
  try {
    assert.equal(M639_CONTRACT, "aethel.enterprise-runtime.m639-vercel-durable-experience-bridge/1");
    assert.ok(TENANT_ID_PATTERN.test(M639_FOUNDER_NAMESPACE));

    const prod = { VERCEL: "1", VERCEL_ENV: "production" };
    setEnv(prod);
    await assertAllClosed();
    setEnv({ ...prod, SHIYAN_STORAGE_BACKEND: "neon" });
    await assertAllClosed();
    setEnv({ ...prod, SHIYAN_STORAGE_BACKEND: "neon", SHIYAN_STORAGE_URL: "postgresql://shiyan_app:" + SECRET + "@m639.example.invalid/neondb" });
    await assertAllClosed();
    console.log("M639_1 PASS: Vercel production without valid Neon fails closed with 503 STORAGE_NOT_CONFIGURED and 0 filesystem accesses");

    setEnv({ ...prod, SHIYAN_STORAGE_BACKEND: "filesystem" });
    await assertAllClosed();
    console.log("M639_2 PASS: filesystem backend refused in Vercel production");

    assert.equal(isEphemeralRoot("/tmp/x"), true);
    assert.equal(isEphemeralRoot("/var/tmp/x"), true);
    assert.equal(isEphemeralRoot(path.join(tmpdir(), "x")), true);
    assert.equal(isEphemeralRoot(ROOT + "/../../../../../../../../../tmp/x"), true);
    assert.equal(isEphemeralRoot(localRoot), isEphemeralRoot(ROOT));
    for (const backend of [undefined, "filesystem"]) {
      setEnv({ VERCEL: "1", AETHEL_HF_MEMORY_ROOT: "/tmp/m639-refused", ...(backend ? { SHIYAN_STORAGE_BACKEND: backend } : {}) });
      await assertAllClosed();
      const refused = resolveExperienceBridge();
      assert.ok(!refused.ok && refused.error.includes("ephemeral temp storage"));
      setEnv({ VERCEL: "1", VERCEL_ENV: "preview", AETHEL_HF_MEMORY_ROOT: tempRoot, ...(backend ? { SHIYAN_STORAGE_BACKEND: backend } : {}) });
      await assertAllClosed();
    }
    setEnv({ VERCEL: "1", VERCEL_ENV: "preview", SHIYAN_STORAGE_BACKEND: "filesystem" });
    await assertAllClosed();
    setEnv({ VERCEL: "1", VERCEL_ENV: "preview", SHIYAN_STORAGE_BACKEND: "filesystem", AETHEL_HF_MEMORY_ROOT: localRoot });
    await assertAllClosed();
    assert.deepEqual(readdirSync(tempBase), []);
    console.log("M639_3 PASS: ephemeral temp roots refused on Vercel with zero fallback");

    for (const urlKey of ["SHIYAN_STORAGE_URL", "SHIYAN_DATABASE_URL"]) {
      const resolved = resolveExperienceBridge({ ...prod, SHIYAN_STORAGE_BACKEND: "neon", [urlKey]: NEON_URL });
      assert.equal(resolved.backend, "neon");
    }
    assertClosed(resolveExperienceBridge({
      ...prod, SHIYAN_STORAGE_BACKEND: "neon", SHIYAN_STORAGE_URL: NEON_URL,
      AETHEL_TENANT_KEYS: JSON.stringify({ [M639_FOUNDER_NAMESPACE]: "a".repeat(64) }),
    }));

    setEnv({ ...prod, SHIYAN_STORAGE_BACKEND: "neon", SHIYAN_STORAGE_URL: NEON_URL });
    const backend = resolveStorageBackend();
    assert.ok(backend.kind === "neon");
    pool = poolFor("storage", backend.database);
    const table = emulateNeon(pool);
    table.push({ tenant_id: "customer-a", experience_id: "customer-1", record_json: "{}", content_sha256: "0".repeat(64), proof_timestamp: new Date() });
    fsHits = 0;
    await quiet(async () => {
      const bridge = resolveExperienceBridge();
      assert.ok(bridge.ok && bridge.backend === "neon");
      assert.equal(bridge.namespace, M639_FOUNDER_NAMESPACE);

      const empty = await getFlywheel();
      assert.equal(empty.status, 200);
      assert.equal((await empty.json()).latest, null);

      const input = fixture("m639-run-1");
      const emitted = await emitTrainingRecord(input, new HFMemory(tempRoot));
      assert.ok(emitted.ok);
      assert.equal(emitted.backend, "neon");
      assert.equal(emitted.retrieved_for_next_action, true);
      const expected = {
        ...input, tenant_id: M639_FOUNDER_NAMESPACE,
        provenance: { ...input.provenance, source: "training-emitter/" + input.provenance.source },
      };
      assert.deepEqual(emitted.record, expected);
      assert.deepEqual(await bridge.readById(input.experience_id), expected);
      await assert.rejects(() => emitTrainingRecord(input), /Append-only/);
      await assert.rejects(() => emitTrainingRecord(fixture("m639-foreign", { tenant_id: "customer-a" })), /founder namespace/);

      const flywheel = await (await getFlywheel()).json();
      assert.deepEqual(flywheel.latest, expected);
      assert.equal(flywheel.proposal.experience_id, input.experience_id);

      const state = await readDurableOperationalState([]);
      assert.equal(state.memory_source, "hf-memory");
      assert.equal(state.self.z, input.z_next_action);
      for (const response of [await getSelf(), await postSelf(post("/api/self", { outcomes: [] })),
        await postAB(post("/api/ab", { actor: "A", action: "PROPOSE", outcomes: [] }))]) {
        assert.equal(response.status, 200);
        assert.equal((await response.json()).proposal.experience_id, input.experience_id);
      }
      const text = await postMemory(post("/api/memory", { kind: "training", record: { clusterId: "c1", domain: "check", input: "text" } }));
      assert.equal(text.status, 200);
      const textBody = await text.json();
      assert.equal(textBody.backend, "neon");
      assert.equal(textBody.record.reuse_eligibility, false);
      assert.equal(readOperationalState([]).memory_source, "local-outcome-fallback");

      const opened = await openExperienceMemory();
      assert.ok(opened.ok);
      assert.equal(opened.memory.writeExperience(fixture("m639-snapshot")).ok, false);

      process.env.AETHEL_HF_MEMORY_ROOT = tempRoot;
      assert.equal((await getFlywheel()).status, 200);
      delete process.env.AETHEL_HF_MEMORY_ROOT;

      const row = table.find((r) => r.experience_id === input.experience_id)!;
      const bytes = row.record_json;
      row.record_json = bytes.replace("error=0.4", "tampered");
      assert.equal((await getFlywheel()).status, 500);
      assert.equal((await readDurableOperationalState([])).memory_error, "HF memory unavailable");
      row.record_json = bytes;
    });
    assert.equal(fsHits, 0, "no filesystem memory access on Neon");
    assert.equal(table.filter((r) => r.tenant_id === "customer-a").length, 1);
    console.log("M639_4 PASS: Neon backend resolves, round-trips records, verifies integrity, and ignores customer tenants");

    for (const extra of [{}, { SHIYAN_STORAGE_BACKEND: "filesystem" }] as Record<string, string>[]) {
      const root = path.join(localRoot, extra.SHIYAN_STORAGE_BACKEND ?? "default");
      setEnv({ AETHEL_HF_MEMORY_ROOT: root, ...extra });
      fsHits = 0;
      await quiet(async () => {
        assert.equal(resolveExperienceBridge().backend, "filesystem");
        const input = fixture("m639-local-1");
        const emitted = await emitTrainingRecord(input);
        assert.ok(emitted.ok);
        assert.equal(emitted.backend, "local-hf-memory");
        assert.equal(emitted.record.tenant_id, undefined);
        assert.ok(existsSync(path.join(root, "founder-z", "experiences", input.experience_id + ".json")));
        assert.equal(readOperationalState([]).memory_source, "hf-memory");
        assert.equal((await readDurableOperationalState([])).self.z, input.z_next_action);
        assert.equal((await (await getFlywheel()).json()).latest.experience_id, input.experience_id);
      });
      assert.ok(fsHits > 0);
    }
    setEnv({ AETHEL_HF_MEMORY_ROOT: tempRoot });
    await quiet(async () => {
      assert.equal((await emitTrainingRecord(fixture("m639-offline-tmp"))).ok, true);
    });
    console.log("M639_5 PASS: local filesystem behavior preserved off Vercel");

    assert.equal(logs.some((line) => line.includes(SECRET) || line.includes(NEON_URL)), false);
    const banned = [
      new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
      new RegExp(":\\s*" + "an" + "y\\b"),
      new RegExp("\\bas\\s+" + "an" + "y\\b"),
      new RegExp("<" + "an" + "y>"),
    ];
    const guarded = new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i");
    for (const rel of FILES) {
      const content = readFileSync(path.join(ROOT, rel), "utf8");
      for (const re of banned) assert.equal(re.test(content), false, rel + " banned " + String(re));
      assert.equal(guarded.test(content) || guarded.test(rel), false, rel + " protected");
    }
    console.log("M639_6 PASS: 0 secret leaks, 0 banned terms, 0 protected-path matches");
    console.log("M639 PASS: Vercel durable experience bridge verified");
  } finally {
    Object.assign(proto, original);
    for (const [k, v] of prior) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
    rmSync(tempBase, { recursive: true, force: true });
    rmSync(localRoot, { recursive: true, force: true });
    if (pool) await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.stack ?? err.message : String(err));
  process.exit(1);
});
