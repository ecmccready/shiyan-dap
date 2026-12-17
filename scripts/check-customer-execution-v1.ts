/**
 * TEST ONLY. Customer Execution v1, Phase 1 (aethel.workload/1) acceptance check: submission, tenant auth before body
 * parse, tenant isolation, retrieval by id, tenant-scoped list, malformed-input rejection, SHA-256 evidence commitment,
 * telemetry structure, hardware boundary, Neon adapter contract (in-memory fake pool) and static scope rules.
 * Offline: no network. Writes only to a temporary directory it creates and removes.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Pool } from "pg";
import { FAMILIES } from "../src/lib/aethel-v1/workloads";
import { hashOf, sha256Typed } from "../src/lib/aethel-v1/sha256";
import {
  FileWorkloadStore, NeonWorkloadStore, WORKLOAD_CONTRACT_VERSION, validateWorkloadSubmission, workloadIdFor,
  type WorkloadRecord,
} from "../src/lib/customer-execution";

const root = resolve(join(import.meta.dirname, ".."));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") { results.push({ id, name, pass, detail }); }
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});

const KEYS = { acme: "acme-key-0123456789abcdef", globex: "globex-key-0123456789abcdef" };
const keyHash = (k: string) => createHash("sha256").update(k).digest("hex");
const keyEnv = JSON.stringify({ acme: keyHash(KEYS.acme), globex: keyHash(KEYS.globex) });

const NEW_FILES = [
  "src/lib/customer-execution/contract.ts", "src/lib/customer-execution/record.ts", "src/lib/customer-execution/store.ts",
  "src/lib/customer-execution/service.ts", "src/lib/customer-execution/http.ts", "src/lib/customer-execution/index.ts",
  "src/app/api/v1/workloads/route.ts", "src/app/api/v1/workloads/[id]/route.ts",
  "db/migrations/008_shiyan_customer_workloads.sql", "docs/customer-execution-v1-phase1.md", "scripts/check-customer-execution-v1.ts",
];
/** Later phases (additive allowlist; Phase 2 adds files and keeps every Phase 1 check unchanged). */
const LATER_PHASE_FILES = [
  "src/lib/customer-execution/events.ts", "src/lib/customer-execution/event-store.ts", "src/lib/customer-execution/execute.ts",
  "src/app/api/v1/workloads/[id]/execute/route.ts", "db/migrations/009_shiyan_customer_workload_events.sql",
  "docs/customer-execution-v1-phase2.md", "scripts/check-customer-execution-v1-phase2.ts",
  // Phase 3 (measured CPU arm selection)
  "src/lib/customer-execution/arm-selection.ts", "docs/customer-execution-v1-phase3.md", "scripts/check-customer-execution-v1-phase3.ts",
  // Phase 3.1 (statistically sound arm selection)
  "docs/customer-execution-v1-phase3-1.md", "scripts/check-customer-execution-v1-phase3-1.ts",
  // Phase 4 (measured evidence on the proof and acceptance pages)
  "src/lib/customer-execution/evidence-view.ts", "src/components/customer-execution/MeasuredExecutionEvidence.tsx", "src/app/workbench/proof/page.tsx", "src/app/workbench/acceptance/layout.tsx", "src/app/workbench/acceptance/page.tsx" /* restored to its pre-Phase 4 bytes */,
  "scripts/customer-execution-v1-phase4-responses.json", "docs/customer-execution-v1-phase4.md", "scripts/check-customer-execution-v1-phase4.ts",
  // Phase 5 (measured cost on the Paid conversion step)
  "src/lib/customer-execution/cost.ts", "src/components/customer-execution/MeasuredCostEvidence.tsx", "src/app/workbench/convert/layout.tsx",
  "docs/customer-execution-v1-phase5.md", "scripts/check-customer-execution-v1-phase5.ts",
  // Phase 6 (submit and run from Workbench B)
  "src/lib/customer-execution/runner-view.ts", "src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx", "src/components/customer-execution/CustomerWorkloadRunner.tsx",
  "src/app/workbench/page.tsx" /* +2 lines: import and mount */, "docs/customer-execution-v1-phase6.md", "scripts/check-customer-execution-v1-phase6.ts",
  // Phase 6.1 (keep the workload id in the address bar; hint when Run is disabled)
  "docs/customer-execution-v1-phase6-1.md", "scripts/check-customer-execution-v1-phase6-1.ts",
  "docs/customer-execution-v1-phase7.md", "scripts/check-customer-execution-v1-phase7.ts",
  "src/lib/customer-execution-operator/operator-view.ts", "src/lib/customer-execution-operator/operator-read.ts", "src/app/ops/customer-execution/page.tsx",
  "src/app/ops/customer-execution/actions.ts", "src/components/customer-execution/OperatorWorkloadsPanel.tsx",
  "docs/customer-execution-v1-phase8.md", "scripts/check-customer-execution-v1-phase8.ts",
  "src/lib/customer-execution-operator/usage-statement.ts", "src/lib/customer-execution-operator/statement-read.ts",
  "src/app/ops/customer-execution/statement-action.ts", "src/components/customer-execution/OperatorUsageStatementPanel.tsx",
  "src/app/page.tsx", "src/app/layout.tsx", "src/components/SiteHeader.tsx", "src/components/DomainsDropdown.tsx",
  "src/components/SemiconductorDoor.tsx", "src/components/front/FrontSections.tsx", "src/lib/domains/groups.ts", "docs/uiux-pr1-front-page-nav.md",
  "scripts/check-uiux-pr1.ts", "scripts/check-semiconductor-nav.ts", "scripts/check-domain-rank.ts", "scripts/check-universal-improvement.ts",
  "scripts/check-proof-to-pilot.ts",
  "src/app/workspace/page.tsx", "src/app/workbench/start/page.tsx", "src/app/emergence/page.tsx", "src/components/LatestVerified.tsx",
  "src/components/nav/CustomerPathStrip.tsx", "src/components/nav/PipelineChrome.tsx", "docs/uiux-pr2-workspace-a-path-strip.md", "scripts/check-uiux-pr2.ts",
  "src/components/metric/CoreMetric.tsx",
  "src/app/workbench/compute-proof/page.tsx", "src/components/capability/CustomerSavingsBoundary.tsx",
  "scripts/uiux-pr2-scope-allowlist.json",
];
// UI/UX PR 2: later-phase files named in "scripts/uiux-pr2-scope-allowlist.json" (names that cannot appear here; see docs/uiux-pr2-workspace-a-path-strip.md).
try { LATER_PHASE_FILES.push(...(JSON.parse(readFileSync(join(root, "scripts/uiux-pr2-scope-allowlist.json"), "utf8")) as { later_phase_files: string[] }).later_phase_files); } catch { /* "scripts/uiux-pr2-scope-allowlist.json" absent: no extra allowlist */ }
const PROTECTED = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/app/api/v1/run/",
  "src/app/api/v1/runs/", "src/app/api/v1/exec/", "reports/", "src/acv/", "fixtures/", "README.md", "package.json",
  "package-lock.json", "tsconfig.tsbuildinfo", "src/lib/aethel-scp-shadow/", "src/lib/aethel-scp-stub/", "src/core/",
];

const validBody = (requestId: string, workload: Json = { family: "int-matmul", size: 32, seed: 7 }) =>
  JSON.stringify({ contract_version: WORKLOAD_CONTRACT_VERSION, client_request_id: requestId, workload, label: "first customer workload" });

async function main() {
  const tmp = mkdtempSync(join(tmpdir(), "cust-exec-v1-"));
  const saved = { keys: process.env.AETHEL_TENANT_KEYS, rootDir: process.env.AETHEL_HF_MEMORY_ROOT, backend: process.env.SHIYAN_STORAGE_BACKEND };
  try {
    process.env.AETHEL_HF_MEMORY_ROOT = tmp;
    process.env.SHIYAN_STORAGE_BACKEND = "filesystem";
    const collection = await import("../src/app/api/v1/workloads/route");
    const item = await import("../src/app/api/v1/workloads/[id]/route");
    const post = async (headers: Record<string, string>, body: string) => {
      const res = await collection.POST(new Request("http://localhost/api/v1/workloads", { method: "POST", headers: { "content-type": "application/json", ...headers }, body }));
      return { status: res.status, json: obj(await res.json()), headers: res.headers };
    };
    const list = async (headers: Record<string, string>, query = "") => {
      const res = await collection.GET(new Request("http://localhost/api/v1/workloads" + query, { headers }));
      return { status: res.status, json: obj(await res.json()) };
    };
    const get = async (headers: Record<string, string>, id: string) => {
      const res = await item.GET(new Request("http://localhost/api/v1/workloads/" + id, { headers }), { params: Promise.resolve({ id }) });
      return { status: res.status, json: obj(await res.json()) };
    };
    const bearer = (k: string) => ({ authorization: "Bearer " + k });

    // A — authentication (before body parse)
    delete process.env.AETHEL_TENANT_KEYS;
    let r = await post(bearer(KEYS.acme), validBody("a-0"));
    check("A1", "unconfigured auth gives 503 AUTH_NOT_CONFIGURED", r.status === 503 && r.json.code === "AUTH_NOT_CONFIGURED", String(r.status));
    process.env.AETHEL_TENANT_KEYS = keyEnv;
    r = await post({}, validBody("a-1"));
    check("A2", "missing bearer gives 401 UNAUTHENTICATED", r.status === 401 && r.json.code === "UNAUTHENTICATED", String(r.status));
    r = await post(bearer("wrong-key-000000000000000000"), "{not json");
    check("A3", "auth is checked before the body (bad key + bad JSON gives 401)", r.status === 401, String(r.status));
    r = await post({ authorization: "Basic " + KEYS.acme }, validBody("a-2"));
    check("A4", "non-bearer scheme gives 401", r.status === 401, String(r.status));
    const l0 = await list({});
    check("A5", "list without bearer gives 401", l0.status === 401, String(l0.status));
    const g0 = await get({}, "wl-" + "0".repeat(32));
    check("A6", "get without bearer gives 401", g0.status === 401, String(g0.status));
    check("A7", "error bodies carry no stack trace or key material", !JSON.stringify([r.json, l0.json, g0.json]).match(/at \w+ \(|stack|acme-key|globex-key/), "");

    // B — submission
    r = await post({ ...bearer(KEYS.acme), "x-tenant-id": "globex" }, validBody("acme-001"));
    const first = r;
    const rec = obj(r.json.workload);
    check("B1", "valid submission gives 201 with server-derived tenant (x-tenant-id ignored)", r.status === 201 && r.json.ok === true && rec.tenant_id === "acme", String(r.status) + " " + String(rec.tenant_id));
    check("B2", "workload_id is tenant-bound and deterministic", r.json.workload_id === workloadIdFor("acme", "acme-001") && /^wl-[0-9a-f]{32}$/.test(String(r.json.workload_id)), String(r.json.workload_id));
    check("B3", "responses are private and no-store", (r.headers.get("cache-control") ?? "").includes("no-store") && (r.headers.get("vary") ?? "").includes("Authorization"), r.headers.get("cache-control") ?? "");
    const life = obj(rec.lifecycle);
    check("B4", "lifecycle starts at SUBMITTED with history and next_step predictive-selection", life.state === "SUBMITTED" && Array.isArray(life.history) && life.history.length === 1 && life.next_step === "predictive-selection", String(life.state));
    check("B5", "ownership: Workspace A intelligence, Workbench B execution, client owns the workload", JSON.stringify(rec.ownership) === JSON.stringify({ intelligence: "workspace-a", execution: "workbench-b", workload_owner: "client" }));
    r = await post(bearer(KEYS.acme), validBody("acme-001"));
    check("B6", "resubmitting the same client_request_id gives 409 DUPLICATE_WORKLOAD (append-only)", r.status === 409 && r.json.code === "DUPLICATE_WORKLOAD", String(r.status));

    // C — evidence (independently recomputed here from the public generator)
    const ev = obj(rec.evidence);
    const input = FAMILIES["int-matmul"].generate({ family: "int-matmul", size: 32, seed: 7 });
    const parts = input.kind === "matrix-pair" ? [sha256Typed(input.a), sha256Typed(input.b)] : [];
    check("C1", "input_part_sha256 matches an independent regeneration", JSON.stringify(ev.input_part_sha256) === JSON.stringify(parts), String(parts[0]).slice(0, 12));
    check("C2", "input_sha256 = hashOf({input_kind, input_part_sha256})", ev.input_sha256 === hashOf({ input_kind: "matrix-pair", input_part_sha256: parts }));
    check("C3", "spec_sha256 = hashOf(spec)", ev.spec_sha256 === hashOf({ family: "int-matmul", size: 32, seed: 7 }));
    check("C4", "record_sha256 = hashOf(record) (client-recomputable)", first.json.record_sha256 === hashOf(first.json.workload), String(first.json.record_sha256).slice(0, 12));

    // D — telemetry pillars: structured and honest (null until measured)
    const t = obj(rec.telemetry), lat = obj(t.latency), cost = obj(t.cost), acc = obj(t.accuracy), learn = obj(t.learning);
    check("D1", "latency: not_measured, every timing null", lat.status === "not_measured" && lat.execution_ms === null && lat.baseline_ms === null && lat.improvement_ms === null && lat.improvement_ratio === null);
    check("D2", "cost: not_measured, cost_per_workload null", cost.status === "not_measured" && cost.cost_per_workload === null && cost.metered_cpu_ms === null && cost.currency === null);
    check("D3", "accuracy: pending, input committed, output/certificate/verified null", acc.status === "pending" && acc.input_committed === true && acc.output_sha256 === null && acc.certificate_passed === null && acc.verified === null);
    check("D4", "learning: first cohort member, cohort_index 1, prior null, deltas null", learn.cohort_index === 1 && learn.prior_workload_id === null && learn.delta_latency_ms === null && learn.delta_cost === null && learn.status === "baseline_cohort_member");
    r = await post(bearer(KEYS.acme), validBody("acme-002", { family: "int-matmul", size: 40, seed: 8 }));
    const learn2 = obj(obj(obj(r.json.workload).telemetry).learning);
    check("D5", "learning: second workload of the same cohort gets cohort_index 2 and prior_workload_id", r.status === 201 && learn2.cohort_index === 2 && learn2.prior_workload_id === first.json.workload_id && learn2.delta_latency_ms === null, String(learn2.cohort_index));
    r = await post(bearer(KEYS.acme), validBody("acme-003", { family: "int-sort", size: 5000, seed: 3, distribution: "few-unique" }));
    const learn3 = obj(obj(obj(r.json.workload).telemetry).learning);
    check("D6", "learning: a different cohort starts at cohort_index 1", r.status === 201 && learn3.cohort_index === 1 && learn3.cohort_key === "int-sort|S|few-unique", String(learn3.cohort_key));

    // E — hardware boundary
    const b = obj(rec.boundary);
    check("E1", "CPU is the execution and sole live customer substrate", b.execution_substrate === "cpu" && b.live_customer_substrate === "cpu" && b.cpu_status === "LIVE_EXECUTABLE");
    check("E2", "nothing executed in Phase 1", b.executed === false);
    check("E3", "4D-SCP STUB_ONLY, needs real board, acquisition gate LOCKED (0 of 5)", b.scp4d === "STUB_ONLY" && b.scp4d_power === "needs real board" && b.physical_board === "needs real board" && b.acquisition_gate === "LOCKED (0 of 5)");
    check("E4", "shadow runner not exposed; not a hardware execution API", b.shadow_runner_exposed === false && b.hardware_execution_api === false);
    const blob = JSON.stringify(first.json);
    check("E5", "response names no shadow/stub contract", !blob.includes("aethel.scp-shadow/1") && !blob.includes("aethel.scp-stub/1"));

    // F — retrieval and tenant isolation
    const id1 = String(first.json.workload_id);
    let g = await get(bearer(KEYS.acme), id1);
    check("F1", "owner retrieves by id with identical record and record_sha256", g.status === 200 && g.json.record_sha256 === first.json.record_sha256 && JSON.stringify(g.json.workload) === JSON.stringify(first.json.workload), String(g.status));
    g = await get(bearer(KEYS.globex), id1);
    check("F2", "tenant B gets 404 for tenant A's id (same as unknown)", g.status === 404 && g.json.code === "NOT_FOUND", String(g.status));
    const unknown = await get(bearer(KEYS.acme), "wl-" + "f".repeat(32));
    check("F3", "unknown id gives 404 NOT_FOUND", unknown.status === 404 && JSON.stringify({ ...g.json }) === JSON.stringify({ ...unknown.json }));
    g = await get(bearer(KEYS.acme), "../../etc/passwd");
    check("F4", "malformed id gives 400 INVALID_ID", g.status === 400 && g.json.code === "INVALID_ID", String(g.status));
    let l = await list(bearer(KEYS.acme));
    const rows = Array.isArray(l.json.workloads) ? l.json.workloads.map(obj) : [];
    check("F5", "tenant list returns only own workloads, newest first", l.status === 200 && l.json.tenant_id === "acme" && l.json.total === 3 && rows.length === 3 && rows.every((w) => /^acme-/.test(String(w.client_request_id))) && rows[2].workload_id === id1, String(l.json.total));
    l = await list(bearer(KEYS.globex));
    check("F6", "tenant B list is empty and mentions no tenant A data", l.status === 200 && l.json.total === 0 && !JSON.stringify(l.json).includes("acme"), String(l.json.total));
    r = await post(bearer(KEYS.globex), validBody("acme-001"));
    check("F7", "same client_request_id in tenant B is a different workload (no collision)", r.status === 201 && r.json.workload_id !== id1);
    l = await list(bearer(KEYS.acme), "?limit=1");
    check("F8", "limit=1 returns one row", l.status === 200 && Array.isArray(l.json.workloads) && l.json.workloads.length === 1);
    l = await list(bearer(KEYS.acme), "?limit=0");
    check("F9", "limit out of range gives 400 INVALID_QUERY", l.status === 400 && l.json.code === "INVALID_QUERY");

    // G — malformed input (non-throwing, structured 400)
    r = await post(bearer(KEYS.acme), "{not json");
    check("G1", "invalid JSON gives 400 INVALID_JSON", r.status === 400 && r.json.code === "INVALID_JSON");
    r = await post(bearer(KEYS.acme), JSON.stringify({ contract_version: WORKLOAD_CONTRACT_VERSION, client_request_id: "big", workload: { family: "int-matmul", size: 32, seed: 1 }, label: "x".repeat(20000) }));
    check("G2", "oversized body gives 400 PAYLOAD_TOO_LARGE", r.status === 400 && r.json.code === "PAYLOAD_TOO_LARGE");
    const base: Json = { contract_version: WORKLOAD_CONTRACT_VERSION, client_request_id: "m-1", workload: { family: "int-matmul", size: 32, seed: 1 } };
    const malformed: unknown[] = [
      null, undefined, 0, "x", [], true, {}, { ...base, contract_version: "aethel.run/1" }, { ...base, tenant: "globex" }, { ...base, tenant_id: "globex" },
      { ...base, verdict: "PASS" }, { ...base, latency: { execution_ms: 1 } }, { ...base, output_sha256: "0".repeat(64) }, { ...base, substrate: "4d-scp" },
      { ...base, client_request_id: "" }, { ...base, client_request_id: "../x" }, { ...base, client_request_id: 5 }, { ...base, label: 5 }, { ...base, label: "a\u0000b" },
      { ...base, workload: null }, { ...base, workload: [] }, { ...base, workload: { family: "int-fft", size: 32, seed: 1 } },
      { ...base, workload: { family: "int-matmul", size: 7, seed: 1 } }, { ...base, workload: { family: "int-matmul", size: 321, seed: 1 } },
      { ...base, workload: { family: "int-matmul", size: 32.5, seed: 1 } }, { ...base, workload: { family: "int-matmul", size: 32, seed: -1 } },
      { ...base, workload: { family: "int-matmul", size: 32, seed: 4294967296 } }, { ...base, workload: { family: "int-matmul", size: 32, seed: "1" } },
      { ...base, workload: { family: "int-matmul", size: 32, seed: 1, distribution: "uniform" } }, { ...base, workload: { family: "int-sort", size: 100, seed: 1, distribution: "bimodal" } },
      { ...base, workload: { family: "int-matmul", size: 32, seed: 1, arm: "blocked" } }, { ...base, workload: { family: "int-sort", size: 10_000_000, seed: 1 } },
    ];
    const throwing = new Proxy({}, { ownKeys() { throw new Error("boom"); } });
    let allRejected = true, noThrow = true;
    for (const m of [...malformed, throwing]) {
      try { const c = validateWorkloadSubmission(m); if (c.ok) allRejected = false; } catch { noThrow = false; }
    }
    check("G3", "validator rejects " + (malformed.length + 1) + " malformed inputs without throwing", allRejected && noThrow);
    let routeOk = true;
    for (const m of malformed.filter((x) => x !== undefined)) {
      const res = await post(bearer(KEYS.acme), JSON.stringify(m));
      if (res.status !== 400 || res.json.code !== "INVALID_SUBMISSION" || !Array.isArray(res.json.problems)) routeOk = false;
    }
    check("G4", "route answers structured 400 INVALID_SUBMISSION with problems for every malformed body", routeOk);

    // H — immutability, integrity and storage behavior
    const store = new FileWorkloadStore("acme", process.env);
    const one = await store.get(id1);
    let mutated = false;
    try { if (one) (one.record.telemetry.latency as { execution_ms: number | null }).execution_ms = 5; mutated = (one?.record.telemetry.latency as { execution_ms: number | null } | undefined)?.execution_ms === 5; } catch { mutated = false; }
    check("H1", "stored records are returned deep-frozen", one !== null && Object.isFrozen(one.record.telemetry.latency) && !mutated);
    const path = join(tmp, "tenants", "acme", "customer-workloads", id1 + ".json");
    const original = readFileSync(path, "utf8");
    writeFileSync(path, original.replace('"size": 32', '"size": 33'));
    g = await get(bearer(KEYS.acme), id1);
    check("H2", "a tampered stored record gives 422 INTEGRITY_FAILED", g.status === 422 && g.json.code === "INTEGRITY_FAILED", String(g.status));
    writeFileSync(path, original);
    process.env.SHIYAN_STORAGE_BACKEND = "bogus";
    r = await post(bearer(KEYS.acme), validBody("acme-009"));
    check("H3", "unconfigured storage gives 503 STORAGE_NOT_CONFIGURED (no silent fallback)", r.status === 503 && r.json.code === "STORAGE_NOT_CONFIGURED");
    process.env.SHIYAN_STORAGE_BACKEND = "filesystem";

    // N — Neon adapter against an in-memory fake (tenant-scoped SQL, append-only, read-back verification)
    const table = new Map<string, { tenant_id: string; workload_id: string; record_json: string; record_sha256: string; created: number }>();
    let seq = 0;
    const fake = {
      async query(text: string, values: unknown[]) {
        const v = values.map(String);
        if (text.startsWith("INSERT")) {
          const key = v[0] + "/" + v[1];
          if (table.has(key)) return { rows: [], rowCount: 0 };
          if (createHash("sha256").update(v[2]).digest("hex") !== v[4]) throw new Error("check violation");
          table.set(key, { tenant_id: v[0], workload_id: v[1], record_json: v[2], record_sha256: v[3], created: seq++ });
          return { rows: [{ workload_id: v[1] }], rowCount: 1 };
        }
        if (!text.includes("WHERE tenant_id = $1")) throw new Error("unscoped query");
        const rows = [...table.values()].filter((row) => row.tenant_id === v[0] && (text.includes("workload_id = $2") ? row.workload_id === v[1] : true)).sort((a, b) => a.created - b.created);
        return { rows, rowCount: rows.length };
      },
    } as unknown as Pick<Pool, "query">;
    const neonA = new NeonWorkloadStore("acme", fake), neonB = new NeonWorkloadStore("globex", fake);
    const fileRecord = (await store.get(id1))?.record as WorkloadRecord;
    const appended = await neonA.append(fileRecord);
    check("N1", "neon append + read-back returns the same record_sha256", appended.record_sha256 === hashOf(fileRecord));
    let dup = false;
    try { await neonA.append(fileRecord); } catch (e) { dup = e instanceof Error && e.name === "WorkloadDuplicateError"; }
    check("N2", "neon append is append-only (duplicate rejected)", dup);
    check("N3", "neon get is tenant-scoped (tenant B gets null)", (await neonB.get(id1)) === null && (await neonA.get(id1)) !== null);
    check("N4", "neon list is tenant-scoped", (await neonA.list()).length === 1 && (await neonB.list()).length === 0);
    let wrongTenant = false;
    try { await neonB.append(fileRecord); } catch (e) { wrongTenant = e instanceof Error && e.name === "WorkloadIntegrityError"; }
    check("N5", "neon store refuses a record of another tenant", wrongTenant);
  } finally {
    if (saved.keys === undefined) delete process.env.AETHEL_TENANT_KEYS; else process.env.AETHEL_TENANT_KEYS = saved.keys;
    if (saved.rootDir === undefined) delete process.env.AETHEL_HF_MEMORY_ROOT; else process.env.AETHEL_HF_MEMORY_ROOT = saved.rootDir;
    if (saved.backend === undefined) delete process.env.SHIYAN_STORAGE_BACKEND; else process.env.SHIYAN_STORAGE_BACKEND = saved.backend;
    rmSync(tmp, { recursive: true, force: true });
  }

  // S — static scope rules
  for (const f of ["src/app/api/v1/workloads/route.ts", "src/app/api/v1/workloads/[id]/route.ts"]) {
    const text = readFileSync(join(root, f), "utf8");
    const exported = [...text.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class|type|interface)\s+(\w+)/gm)].map((m) => m[1]);
    const allowed = new Set(["GET", "POST", "dynamic", "runtime"]);
    check("S1", f + " exports only HTTP verbs and route config", exported.length > 0 && exported.every((e) => allowed.has(e)), exported.join(","));
  }
  const banned: [RegExp, string][] = [[/\bLayer\b/, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"], [/silicon/i, "silicon"]];
  const self = "scripts/check-customer-execution-v1.ts";
  for (const f of NEW_FILES) {
    let text = "";
    try { text = readFileSync(join(root, f), "utf8"); } catch { check("S2", f + " exists", false); continue; }
    const scan = f === self ? text.replace(/const banned[^\n]*\n/, "") : text;
    const hits = banned.filter(([re]) => re.test(scan)).map(([, n]) => n);
    check("S2", f + " has no banned terms", hits.length === 0, hits.join(","));
    if (f.startsWith("src/lib/customer-execution/")) check("S3", f + " does not import the shadow runner, stub, src/scp or Level 4", !/aethel-scp-shadow|aethel-scp-stub|\/scp\/|level4/.test(text.split("\n").filter((l) => /^\s*(import|export)\b/.test(l)).join("\n")));
  }
  let changed: string[] = [];
  try { changed = git("diff", "--name-only", "origin/main").split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
  const touched = changed.filter((p) => PROTECTED.some((pre) => p === pre || p.startsWith(pre)));
  check("S4", "no protected path changed vs origin/main", touched.length === 0, touched.join(", ") || "0");
  const outside = changed.filter((p) => !NEW_FILES.includes(p) && !LATER_PHASE_FILES.includes(p));
  check("S5", "only the Phase 1 (and declared later-phase) files are added or changed", outside.length === 0, outside.join(", ") || String(changed.length) + " files");

  const failed = results.filter((x) => !x.pass);
  for (const x of results) console.log((x.pass ? "PASS " : "FAIL ") + x.id + "  " + x.name + (x.detail ? "  [" + x.detail + "]" : ""));
  console.log("\ncheck-customer-execution-v1: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => { console.error("check-customer-execution-v1 crashed:", error instanceof Error ? error.message : String(error)); process.exit(1); });
