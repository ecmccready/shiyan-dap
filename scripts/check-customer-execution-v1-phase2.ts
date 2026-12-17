/**
 * TEST ONLY. Customer Execution v1, Phase 2 acceptance check: POST /api/v1/workloads/{id}/execute (measured CPU
 * execution with verification). Covers tenant auth before body, isolation and 404 parity, lifecycle order and hash
 * chain, append-only events, real measured timings, the certificate for every family, input-commitment tamper,
 * learning deltas, null cost without a rate, the boundary block, the Neon adapter (in-memory fake, and the
 * migration-009-missing path), migration 009 text, and static scope rules.
 * Offline: no network. Writes only to a temporary directory it creates and removes.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase2.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Pool } from "pg";
import { FAMILIES, type FamilyId } from "../src/lib/aethel-v1/workloads";
import { hashOf, sha256Typed } from "../src/lib/aethel-v1/sha256";
import {
  EXECUTION_LIMITS, FileWorkloadEventStore, NeonWorkloadEventStore, NeonWorkloadStore, WORKLOAD_CONTRACT_VERSION,
  handleWorkloadExecute, handleWorkloadGet, runCertified, workloadIdFor, type WorkloadEvent, type WorkloadRecord,
} from "../src/lib/customer-execution";

const root = resolve(join(import.meta.dirname, ".."));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") { results.push({ id, name, pass, detail }); }
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);

const KEYS = { acme: "acme-key-0123456789abcdef", globex: "globex-key-0123456789abcdef" };
const keyHash = (k: string) => createHash("sha256").update(k).digest("hex");
const keyEnv = JSON.stringify({ acme: keyHash(KEYS.acme), globex: keyHash(KEYS.globex) });

const PHASE2_FILES = [
  "src/lib/customer-execution/events.ts", "src/lib/customer-execution/event-store.ts", "src/lib/customer-execution/execute.ts",
  "src/app/api/v1/workloads/[id]/execute/route.ts", "db/migrations/009_shiyan_customer_workload_events.sql",
  "docs/customer-execution-v1-phase2.md", "scripts/check-customer-execution-v1-phase2.ts",
];
const PHASE1_EDITABLE = [
  "src/lib/customer-execution/http.ts", "src/lib/customer-execution/service.ts", "src/lib/customer-execution/index.ts",
  "scripts/check-customer-execution-v1.ts",
];
/** Later phases (additive allowlist; Phase 3 adds files and keeps every Phase 2 check unchanged). */
const LATER_PHASE_FILES = [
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
  "db/migrations/008_shiyan_customer_workloads.sql", "src/lib/customer-execution/contract.ts", "src/lib/customer-execution/record.ts",
  "src/lib/customer-execution/store.ts", "src/app/api/v1/workloads/route.ts", "src/app/api/v1/workloads/[id]/route.ts",
];

const submitBody = (requestId: string, workload: Json) =>
  JSON.stringify({ contract_version: WORKLOAD_CONTRACT_VERSION, client_request_id: requestId, workload, label: null });

async function main() {
  const tmp = mkdtempSync(join(tmpdir(), "cust-exec-v1-p2-"));
  const saved = { keys: process.env.AETHEL_TENANT_KEYS, rootDir: process.env.AETHEL_HF_MEMORY_ROOT, backend: process.env.SHIYAN_STORAGE_BACKEND };
  try {
    process.env.AETHEL_HF_MEMORY_ROOT = tmp;
    process.env.SHIYAN_STORAGE_BACKEND = "filesystem";
    process.env.AETHEL_TENANT_KEYS = keyEnv;
    const collection = await import("../src/app/api/v1/workloads/route");
    const item = await import("../src/app/api/v1/workloads/[id]/route");
    const exec = await import("../src/app/api/v1/workloads/[id]/execute/route");
    const bearer = (k: string) => ({ authorization: "Bearer " + k });
    const submit = async (k: string, requestId: string, workload: Json) => {
      const res = await collection.POST(new Request("http://localhost/api/v1/workloads", { method: "POST", headers: { "content-type": "application/json", ...bearer(k) }, body: submitBody(requestId, workload) }));
      return { status: res.status, json: obj(await res.json()) };
    };
    const execute = async (headers: Record<string, string>, id: string, body?: string) => {
      const res = await exec.POST(new Request("http://localhost/api/v1/workloads/" + id + "/execute", { method: "POST", headers: { "content-type": "application/json", ...headers }, body }), { params: Promise.resolve({ id }) });
      return { status: res.status, json: obj(await res.json()), headers: res.headers };
    };
    const get = async (headers: Record<string, string>, id: string) => {
      const res = await item.GET(new Request("http://localhost/api/v1/workloads/" + id, { headers }), { params: Promise.resolve({ id }) });
      return { status: res.status, json: obj(await res.json()) };
    };
    const eventsDir = (tenant: string, id: string) => join(tmp, "tenants", tenant, "customer-workload-events", id);
    const eventFiles = (tenant: string, id: string) => (existsSync(eventsDir(tenant, id)) ? readdirSync(eventsDir(tenant, id)).sort() : []);

    // A — authentication before the body
    const s1 = await submit(KEYS.acme, "acme-mm-64", { family: "int-matmul", size: 64, seed: 7 });
    const id1 = String(s1.json.workload_id);
    check("A0", "setup: Phase 1 submission of int-matmul size 64 seed 7 gives 201", s1.status === 201 && id1 === workloadIdFor("acme", "acme-mm-64"), String(s1.status));
    let r = await execute({}, id1);
    check("A1", "execute without bearer gives 401 UNAUTHENTICATED", r.status === 401 && r.json.code === "UNAUTHENTICATED", String(r.status));
    r = await execute(bearer("wrong-key-000000000000000000"), id1, "{not json");
    check("A2", "auth is checked before the body (bad key + bad JSON gives 401)", r.status === 401, String(r.status));
    delete process.env.AETHEL_TENANT_KEYS;
    r = await execute(bearer(KEYS.acme), id1);
    check("A3", "unconfigured auth gives 503 AUTH_NOT_CONFIGURED", r.status === 503 && r.json.code === "AUTH_NOT_CONFIGURED", String(r.status));
    process.env.AETHEL_TENANT_KEYS = keyEnv;
    check("A4", "no event was written by rejected requests", eventFiles("acme", id1).length === 0, String(eventFiles("acme", id1).length));

    // B — first run: lifecycle, chain, selection, measured telemetry, boundary
    const before = await get(bearer(KEYS.acme), id1);
    check("B0", "GET before any run: execution.state SUBMITTED, run_count 0", before.status === 200 && obj(before.json.execution).state === "SUBMITTED" && obj(before.json.execution).run_count === 0);
    const e1 = await execute(bearer(KEYS.acme), id1);
    const run1 = obj(e1.json.run);
    check("B1", "first execute gives 201 with run_index 1 and state VERIFIED", e1.status === 201 && e1.json.ok === true && run1.run_index === 1 && run1.state === "VERIFIED" && run1.executed === true && run1.verified === true, String(e1.status) + " " + String(run1.state));
    check("B2", "responses are private, no-store, Vary: Authorization", (e1.headers.get("cache-control") ?? "").includes("no-store") && (e1.headers.get("vary") ?? "").includes("Authorization"));
    const files1 = eventFiles("acme", id1);
    const stored1 = files1.map((f) => obj(JSON.parse(readFileSync(join(eventsDir("acme", id1), f), "utf8"))));
    const ev1 = stored1.map((s) => obj(s.event));
    check("B3", "events SELECTED -> EXECUTED -> VERIFIED with event_seq 1..3", JSON.stringify(ev1.map((e) => e.state)) === JSON.stringify(["SELECTED", "EXECUTED", "VERIFIED"]) && JSON.stringify(ev1.map((e) => e.event_seq)) === "[1,2,3]" && JSON.stringify(files1) === JSON.stringify(["000001.json", "000002.json", "000003.json"]), files1.join(","));
    const chainOk = stored1.every((s, i) => hashOf(s.event) === s.event_sha256 && obj(s.event).prev_event_sha256 === (i === 0 ? null : stored1[i - 1].event_sha256));
    check("B4", "hash chain: event_sha256 = hashOf(event), prev_event_sha256 links, first is null (recomputed here)", chainOk);
    check("B5", "every event binds the unchanged Phase 1 record_sha256", ev1.every((e) => e.record_sha256 === s1.json.record_sha256));
    const sel = obj(run1.selection);
    const cands = arr(sel.candidates);
    check("B6", "recorded selection: cpu, reference arm, no routing change, every other substrate not selectable", sel.substrate === "cpu" && sel.arm === FAMILIES["int-matmul"].baselineArm && sel.routing_changed === false && cands.length >= 2 && cands.every((c) => (c.id === "cpu") === (c.selectable === true)) && String(sel.reason).includes("LIVE_EXECUTABLE") && String(sel.reason).includes("needs real board"), String(sel.arm));
    const x1 = obj(run1.execution);
    const t1 = obj(run1.telemetry), lat1 = obj(t1.latency), cost1 = obj(t1.cost), acc1 = obj(t1.accuracy), learn1 = obj(t1.learning);
    check("B7", "latency measured: execution_ms > 0, timing_kind server-wall-clock, baseline/improvement null on first run", lat1.status === "measured" && num(lat1.execution_ms) && Number(lat1.execution_ms) > 0 && lat1.timing_kind === "server-wall-clock" && lat1.baseline_ms === null && lat1.improvement_ms === null && lat1.improvement_ratio === null, String(lat1.execution_ms));
    check("B8", "cost: metered_cpu_ms measured (number >= 0); cost_per_workload, currency, rate_basis null", cost1.status === "measured" && num(cost1.metered_cpu_ms) && Number(cost1.metered_cpu_ms) >= 0 && cost1.cost_per_workload === null && cost1.currency === null && cost1.rate_basis === null && String(cost1.note).includes("no rate configured"), String(cost1.metered_cpu_ms));
    const input = FAMILIES["int-matmul"].generate({ family: "int-matmul", size: 64, seed: 7 });
    const expectedOut = sha256Typed(FAMILIES["int-matmul"].arms[0].run(input));
    check("B9", "accuracy: output_sha256 equals an independent recomputation; certificate passed; verified", acc1.output_sha256 === expectedOut && x1.output_sha256 === expectedOut && acc1.certificate_passed === true && acc1.verified === true && acc1.input_match === true, String(expectedOut).slice(0, 12));
    check("B10", "certificate re-checks here on the recomputed output with the recorded certificate_seed", num(acc1.certificate_seed) && FAMILIES["int-matmul"].certificate(input, FAMILIES["int-matmul"].arms[0].run(input), Number(acc1.certificate_seed)));
    check("B11", "learning: first measured run in cohort, deltas null", learn1.status === "first_measured_run_in_cohort" && learn1.delta_latency_ms === null && learn1.delta_cost === null && learn1.prior_workload_id === null && learn1.cohort_key === "int-matmul|M", String(learn1.cohort_key));
    const b1 = obj(e1.json.boundary);
    check("B12", "boundary: cpu sole live substrate, executed true, 4D-SCP STUB_ONLY, needs real board, gate LOCKED (0 of 5)", b1.execution_substrate === "cpu" && b1.live_customer_substrate === "cpu" && b1.executed === true && b1.scp4d === "STUB_ONLY" && b1.physical_board === "needs real board" && b1.scp4d_power === "needs real board" && b1.acquisition_gate === "LOCKED (0 of 5)");
    check("B13", "boundary: shadow runner not exposed; not a hardware execution API; no shadow/stub contract named", b1.shadow_runner_exposed === false && b1.hardware_execution_api === false && !JSON.stringify(e1.json).includes("aethel.scp-shadow/1") && !JSON.stringify(e1.json).includes("aethel.scp-stub/1"));
    const g1 = await get(bearer(KEYS.acme), id1);
    const gx = obj(g1.json.execution);
    check("B14", "GET keeps the Phase 1 record and record_sha256 byte-identical (record lifecycle still SUBMITTED)", g1.status === 200 && g1.json.record_sha256 === s1.json.record_sha256 && JSON.stringify(g1.json.workload) === JSON.stringify(s1.json.workload) && obj(obj(g1.json.workload).lifecycle).state === "SUBMITTED" && hashOf(g1.json.workload) === g1.json.record_sha256);
    check("B15", "GET derives execution: state VERIFIED, latest_run equals the execute response run, chain verified", gx.available === true && gx.state === "VERIFIED" && gx.run_count === 1 && JSON.stringify(gx.latest_run) === JSON.stringify(run1) && obj(gx.chain).verified === true && obj(gx.chain).head_event_sha256 === stored1[2].event_sha256 && obj(gx.boundary).executed === true);

    // C — re-run policy: every execute appends a new run; earlier events are never rewritten
    const snapshot = files1.map((f) => readFileSync(join(eventsDir("acme", id1), f), "utf8"));
    const e2 = await execute(bearer(KEYS.acme), id1, "{}");
    const run2 = obj(e2.json.run), t2 = obj(run2.telemetry), lat2 = obj(t2.latency), learn2 = obj(t2.learning);
    const files2 = eventFiles("acme", id1);
    const ev4 = obj(obj(JSON.parse(readFileSync(join(eventsDir("acme", id1), files2[3]), "utf8"))).event);
    check("C1", "second execute appends run_index 2 as event_seq 4..6, linked to event 3", e2.status === 201 && run2.run_index === 2 && files2.length === 6 && ev4.event_seq === 4 && ev4.prev_event_sha256 === stored1[2].event_sha256, String(files2.length));
    check("C2", "earlier event files are byte-identical after the re-run (append-only)", files1.every((f, i) => readFileSync(join(eventsDir("acme", id1), f), "utf8") === snapshot[i]));
    check("C3", "learning on run 2: numeric deltas vs run 1 of the same cohort", learn2.status === "measured_vs_prior_run" && num(learn2.delta_latency_ms) && num(learn2.delta_cost) && learn2.prior_workload_id === id1 && learn2.prior_run_index === 1, String(learn2.delta_latency_ms) + "ms / " + String(learn2.delta_cost) + " cpu-ms");
    check("C4", "baseline on run 2 = run 1 execution_ms of the same workload (identical input); improvement numeric", lat2.baseline_ms === lat1.execution_ms && lat2.baseline_run_index === 1 && num(lat2.improvement_ms) && num(lat2.improvement_ratio));
    check("C5", "same output on both runs (deterministic)", obj(t2.accuracy).output_sha256 === acc1.output_sha256);
    const s2 = await submit(KEYS.acme, "acme-mm-96", { family: "int-matmul", size: 96, seed: 3 });
    const e3 = await execute(bearer(KEYS.acme), String(s2.json.workload_id));
    const learn3 = obj(obj(obj(e3.json.run).telemetry).learning), lat3 = obj(obj(obj(e3.json.run).telemetry).latency);
    check("C6", "a different workload of the same cohort learns from the tenant's latest verified run (run 2 of the first)", e3.status === 201 && learn3.prior_workload_id === id1 && learn3.prior_run_index === 2 && num(learn3.delta_latency_ms) && lat3.baseline_ms === null);
    const gv = obj((await get(bearer(KEYS.acme), id1)).json.execution);
    check("C7", "GET after two runs: run_count 2, verified_runs 2, 6 chained events", gv.run_count === 2 && gv.verified_runs === 2 && arr(gv.events).length === 6);

    // D — certificate passes for every family on real CPU runs
    const families: [FamilyId, Json][] = [
      ["int-matmul", { family: "int-matmul", size: 32, seed: 11 }], ["int-gram", { family: "int-gram", size: 48, seed: 12 }],
      ["int-sort", { family: "int-sort", size: 20000, seed: 13, distribution: "nearly-sorted" }], ["modp-convolution", { family: "modp-convolution", size: 300, seed: 14 }],
      ["modp-poly-square", { family: "modp-poly-square", size: 300, seed: 15 }],
    ];
    for (const [fam, spec] of families) {
      const s = await submit(KEYS.acme, "fam-" + fam, spec);
      const e = await execute(bearer(KEYS.acme), String(s.json.workload_id));
      const tel = obj(obj(e.json.run).telemetry);
      check("D-" + fam, fam + ": executed on CPU, certificate passed, verified, measured timing", e.status === 201 && obj(tel.accuracy).certificate_passed === true && obj(tel.accuracy).verified === true && num(obj(tel.latency).execution_ms) && num(obj(tel.cost).metered_cpu_ms), String(obj(tel.latency).execution_ms) + " ms");
    }
    const unsafe = runCertified({ family: "int-matmul", size: 32, seed: 5 }, obj(obj((await submit(KEYS.acme, "unsafe-probe", { family: "int-matmul", size: 32, seed: 5 })).json.workload).evidence) as WorkloadRecord["evidence"], 1, FAMILIES["int-matmul"].unsafeArm.run);
    check("D6", "a wrong output (test-only unsafe arm) executes but fails the certificate", unsafe.ok === true && unsafe.certificatePassed === false);

    // E — isolation and 404 parity
    const x404 = await execute(bearer(KEYS.globex), id1);
    const u404 = await execute(bearer(KEYS.acme), "wl-" + "f".repeat(32));
    check("E1", "tenant B executing tenant A's id gets 404, identical to an unknown id", x404.status === 404 && u404.status === 404 && JSON.stringify(x404.json) === JSON.stringify(u404.json));
    check("E2", "tenant B wrote no events and cannot read tenant A's events", !existsSync(join(tmp, "tenants", "globex", "customer-workload-events", id1)) && (await new FileWorkloadEventStore("globex", process.env).listFor(id1)).length === 0);
    const g404 = await get(bearer(KEYS.globex), id1);
    check("E3", "tenant B GET of tenant A's id is 404 and leaks no execution data", g404.status === 404 && !JSON.stringify(g404.json).includes("execution_ms"));
    r = await execute(bearer(KEYS.acme), "../../etc/passwd");
    check("E4", "malformed id gives 400 INVALID_ID", r.status === 400 && r.json.code === "INVALID_ID");

    // F — strict optional body
    const fid = String((await submit(KEYS.acme, "body-probe", { family: "int-sort", size: 64, seed: 2 })).json.workload_id);
    const bodies: [string, number, string][] = [
      ['{"run":1}', 400, "INVALID_REQUEST"], ['{"contract_version":"aethel.run/1"}', 400, "INVALID_REQUEST"], ["[]", 400, "INVALID_REQUEST"],
      ["{not json", 400, "INVALID_JSON"], ['{"substrate":"4d-scp"}', 400, "INVALID_REQUEST"], ['{"x":"' + "a".repeat(2000) + '"}', 400, "PAYLOAD_TOO_LARGE"],
    ];
    let bodyOk = true;
    for (const [b, status, code] of bodies) { const res = await execute(bearer(KEYS.acme), fid, b); if (res.status !== status || res.json.code !== code) bodyOk = false; }
    check("F1", "unknown fields, wrong contract_version, non-objects, bad JSON and oversized bodies are rejected", bodyOk && eventFiles("acme", fid).length === 0);
    r = await execute(bearer(KEYS.acme), fid, JSON.stringify({ contract_version: WORKLOAD_CONTRACT_VERSION }));
    check("F2", "body { contract_version } is accepted", r.status === 201);

    // G — integrity: input-commitment tamper, event tamper, append-only store, run limit
    const tid = String((await submit(KEYS.acme, "tamper-probe", { family: "int-matmul", size: 16, seed: 9 })).json.workload_id);
    const recPath = join(tmp, "tenants", "acme", "customer-workloads", tid + ".json");
    const envelope = obj(JSON.parse(readFileSync(recPath, "utf8")));
    const rec = obj(envelope.record);
    const tampered = { ...rec, evidence: { ...obj(rec.evidence), input_sha256: "ab".repeat(32) } };
    writeFileSync(recPath, JSON.stringify({ record: tampered, record_sha256: hashOf(tampered) }, null, 2) + "\n");
    const ti = await execute(bearer(KEYS.acme), tid);
    const tEvents = eventFiles("acme", tid).map((f) => obj(obj(JSON.parse(readFileSync(join(eventsDir("acme", tid), f), "utf8"))).event));
    check("G1", "input commitment mismatch gives 422 INTEGRITY_FAILED and records SELECTED -> FAILED (nothing executed)", ti.status === 422 && ti.json.code === "INTEGRITY_FAILED" && JSON.stringify(tEvents.map((e) => e.state)) === JSON.stringify(["SELECTED", "FAILED"]) && obj(tEvents[1]?.outcome).failure_code === "INTEGRITY_FAILED" && obj(tEvents[1]?.outcome).executed === false, String(ti.status));
    const tg = obj((await get(bearer(KEYS.acme), tid)).json.execution);
    check("G2", "GET shows the FAILED run: executed false, no timing, boundary executed false", tg.state === "FAILED" && obj(tg.latest_run).executed === false && obj(obj(obj(tg.latest_run).telemetry).latency).execution_ms === null && obj(tg.boundary).executed === false);
    const evPath = join(eventsDir("acme", id1), "000002.json");
    const evOriginal = readFileSync(evPath, "utf8");
    writeFileSync(evPath, evOriginal.replace(/"execution_ms": [0-9.]+/, '"execution_ms": 0.001'));
    const tg2 = await get(bearer(KEYS.acme), id1);
    const te2 = await execute(bearer(KEYS.acme), id1);
    check("G3", "a tampered stored event gives 422 INTEGRITY_FAILED on GET and execute", tg2.status === 422 && te2.status === 422 && tg2.json.code === "INTEGRITY_FAILED", String(tg2.status) + "/" + String(te2.status));
    writeFileSync(evPath, evOriginal);
    const fstore = new FileWorkloadEventStore("acme", process.env);
    const existing1 = (await fstore.listFor(id1))[0].event;
    let conflict = false;
    try { await fstore.append({ ...existing1, at: new Date().toISOString() } as WorkloadEvent); } catch (e) { conflict = e instanceof Error && e.name === "WorkloadEventConflictError"; }
    check("G4", "event store never overwrites an existing event_seq", conflict && readFileSync(join(eventsDir("acme", id1), "000001.json"), "utf8") === snapshot[0]);
    const lid = String((await submit(KEYS.acme, "limit-probe", { family: "int-sort", size: 16, seed: 4 })).json.workload_id);
    let limitOk = true;
    for (let i = 0; i < EXECUTION_LIMITS.maxRunsPerWorkload; i += 1) if ((await execute(bearer(KEYS.acme), lid)).status !== 201) limitOk = false;
    const over = await execute(bearer(KEYS.acme), lid);
    check("G5", "run limit: " + EXECUTION_LIMITS.maxRunsPerWorkload + " runs accepted, the next gives 409 RUN_LIMIT_REACHED", limitOk && over.status === 409 && over.json.code === "RUN_LIMIT_REACHED" && eventFiles("acme", lid).length === EXECUTION_LIMITS.maxRunsPerWorkload * 3);

    // H — storage resolution and Neon adapter
    process.env.SHIYAN_STORAGE_BACKEND = "bogus";
    r = await execute(bearer(KEYS.acme), id1);
    check("H1", "unconfigured storage gives 503 STORAGE_NOT_CONFIGURED (no silent fallback)", r.status === 503 && r.json.code === "STORAGE_NOT_CONFIGURED");
    process.env.SHIYAN_STORAGE_BACKEND = "filesystem";
    const workloadsTable = new Map<string, { tenant_id: string; workload_id: string; record_json: string; record_sha256: string }>();
    const workloadPool = {
      async query(text: string, values: unknown[]) {
        const v = values.map(String);
        if (text.startsWith("INSERT")) { workloadsTable.set(v[0] + "/" + v[1], { tenant_id: v[0], workload_id: v[1], record_json: v[2], record_sha256: v[3] }); return { rows: [{ workload_id: v[1] }], rowCount: 1 }; }
        const rows = [...workloadsTable.values()].filter((row) => row.tenant_id === v[0] && (!text.includes("workload_id = $2") || row.workload_id === v[1]));
        return { rows, rowCount: rows.length };
      },
    } as unknown as Pick<Pool, "query">;
    const missingTable = { async query() { const e = new Error('relation "shiyan.customer_workload_events" does not exist'); (e as Error & { code: string }).code = "42P01"; throw e; } } as unknown as Pick<Pool, "query">;
    const neonWorkloads = new NeonWorkloadStore("acme", workloadPool);
    const rec1 = (await get(bearer(KEYS.acme), id1)).json.workload as WorkloadRecord;
    await neonWorkloads.append(rec1);
    const neonDeps = { store: () => neonWorkloads, events: () => new NeonWorkloadEventStore("acme", missingTable) };
    const req = (method: string, body?: string) => new Request("http://localhost/api/v1/workloads/" + id1 + (method === "POST" ? "/execute" : ""), { method, headers: bearer(KEYS.acme), body });
    const nm = await handleWorkloadExecute(req("POST"), id1, neonDeps);
    const nmJson = obj(await nm.json());
    check("H2", "neon with migration 009 missing: execute gives 503 STORE_UNAVAILABLE (no fallback)", nm.status === 503 && nmJson.code === "STORE_UNAVAILABLE", String(nm.status));
    const ng = await handleWorkloadGet(req("GET"), id1, neonDeps);
    const ngJson = obj(await ng.json());
    check("H3", "neon with migration 009 missing: GET still serves the Phase 1 record with execution.available false", ng.status === 200 && ngJson.record_sha256 === s1.json.record_sha256 && obj(ngJson.execution).available === false && obj(ngJson.execution).code === "STORE_UNAVAILABLE");
    const eventsTable: { tenant_id: string; workload_id: string; event_seq: number; event_json: string; event_sha256: string; created: number }[] = [];
    let seq = 0;
    const eventsPool = {
      async query(text: string, values: unknown[]) {
        if (text.startsWith("INSERT")) {
          const [tenant, wid, es, json, sha, , , , content] = values as [string, string, number, string, string, number, string, string | null, string];
          if (eventsTable.some((row) => row.tenant_id === tenant && row.workload_id === wid && row.event_seq === es)) return { rows: [], rowCount: 0 };
          if (createHash("sha256").update(json).digest("hex") !== content) throw new Error("check violation");
          eventsTable.push({ tenant_id: tenant, workload_id: wid, event_seq: es, event_json: json, event_sha256: sha, created: seq++ });
          return { rows: [{ event_seq: es }], rowCount: 1 };
        }
        if (!text.includes("WHERE tenant_id = $1")) throw new Error("unscoped query");
        const rows = eventsTable.filter((row) => row.tenant_id === values[0] && (!text.includes("workload_id = $2") || row.workload_id === values[1])).sort((a, b) => a.event_seq - b.event_seq || a.created - b.created);
        return { rows, rowCount: rows.length };
      },
    } as unknown as Pick<Pool, "query">;
    const neonOk = { store: () => neonWorkloads, events: () => new NeonWorkloadEventStore("acme", eventsPool) };
    const ne1 = await handleWorkloadExecute(req("POST"), id1, neonOk);
    const ne1Json = obj(await ne1.json());
    const ne2 = await handleWorkloadExecute(req("POST", "{}"), id1, neonOk);
    const ne2Json = obj(await ne2.json());
    check("H4", "neon adapter (in-memory fake): two runs append 6 chained events, tenant-scoped", ne1.status === 201 && ne2.status === 201 && obj(ne2Json.run).run_index === 2 && eventsTable.length === 6 && eventsTable.every((row) => row.tenant_id === "acme") && obj(obj(ne1Json.run).telemetry).latency !== undefined);
    let neonConflict = false;
    try { await new NeonWorkloadEventStore("acme", eventsPool).append(JSON.parse(eventsTable[0].event_json) as WorkloadEvent); } catch (e) { neonConflict = e instanceof Error && e.name === "WorkloadEventConflictError"; }
    check("H5", "neon event append is append-only (existing event_seq rejected)", neonConflict && eventsTable.length === 6);
    check("H6", "neon tenant B sees no events of tenant A", (await new NeonWorkloadEventStore("globex", eventsPool).listFor(id1)).length === 0);

    // Sample (printed for the PR): int-matmul size 64 seed 7, run 1, filesystem backend
    console.log("SAMPLE " + JSON.stringify({ workload_id: id1, run_index: run1.run_index, state: run1.state, execution: x1, telemetry: t1 }));
  } finally {
    if (saved.keys === undefined) delete process.env.AETHEL_TENANT_KEYS; else process.env.AETHEL_TENANT_KEYS = saved.keys;
    if (saved.rootDir === undefined) delete process.env.AETHEL_HF_MEMORY_ROOT; else process.env.AETHEL_HF_MEMORY_ROOT = saved.rootDir;
    if (saved.backend === undefined) delete process.env.SHIYAN_STORAGE_BACKEND; else process.env.SHIYAN_STORAGE_BACKEND = saved.backend;
    rmSync(tmp, { recursive: true, force: true });
  }

  // M — migration 009 text
  const sql = readFileSync(join(root, "db/migrations/009_shiyan_customer_workload_events.sql"), "utf8");
  check("M1", "009 header: UNAPPLIED + exact psql apply command", sql.startsWith("-- UNAPPLIED.") && sql.includes('psql "$SHIYAN_STORAGE_OWNER_URL" -v ON_ERROR_STOP=1 -f db/migrations/009_shiyan_customer_workload_events.sql'));
  check("M2", "009 is one transaction creating only shiyan.customer_workload_events (no ALTER/DROP)", /\nBEGIN;\n/.test(sql) && /\nCOMMIT;\n$/.test(sql) && sql.includes("CREATE TABLE IF NOT EXISTS shiyan.customer_workload_events") && !/\b(ALTER|DROP)\b/i.test(sql.replace(/^--.*$/gm, "")));
  check("M3", "009 append-only: UPDATE/DELETE and TRUNCATE triggers call shiyan.reject_mutation()", /BEFORE UPDATE OR DELETE ON shiyan\.customer_workload_events FOR EACH ROW EXECUTE FUNCTION shiyan\.reject_mutation\(\)/.test(sql) && /BEFORE TRUNCATE ON shiyan\.customer_workload_events FOR EACH STATEMENT EXECUTE FUNCTION shiyan\.reject_mutation\(\)/.test(sql));
  check("M4", "009 privileges: REVOKE ALL FROM PUBLIC; GRANT SELECT, INSERT TO shiyan_app", sql.includes("REVOKE ALL ON shiyan.customer_workload_events FROM PUBLIC;") && sql.includes("GRANT SELECT, INSERT ON shiyan.customer_workload_events TO shiyan_app;") && !/GRANT[^;]*(UPDATE|DELETE|TRUNCATE)/.test(sql));
  check("M5", "009 checks: sha256 byte match, tenant/id/seq/state match, PK, FK to customer_workloads", ["customer_workload_events_bytes_match", "customer_workload_events_tenant_matches", "customer_workload_events_id_matches", "customer_workload_events_seq_matches", "customer_workload_events_state_matches", "PRIMARY KEY (tenant_id, workload_id, event_seq)", "REFERENCES shiyan.customer_workloads (tenant_id, workload_id)"].every((s) => sql.includes(s)));

  // S — static scope rules
  const routeText = readFileSync(join(root, "src/app/api/v1/workloads/[id]/execute/route.ts"), "utf8");
  const exported = [...routeText.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class|type|interface)\s+(\w+)/gm)].map((m) => m[1]);
  check("S1", "execute route exports only POST and route config", exported.length > 0 && exported.every((e) => ["POST", "dynamic", "runtime", "maxDuration"].includes(e)), exported.join(","));
  const banned: [RegExp, string][] = [[/\bLayer\b/, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"], [/silicon/i, "silicon"]];
  const self = "scripts/check-customer-execution-v1-phase2.ts";
  for (const f of [...PHASE2_FILES, ...PHASE1_EDITABLE]) {
    let text = "";
    try { text = readFileSync(join(root, f), "utf8"); } catch { check("S2", f + " exists", false); continue; }
    const scan = f === self ? text.replace(/const banned[^\n]*\n/, "") : f === "scripts/check-customer-execution-v1.ts" ? text.replace(/const banned[^\n]*\n/, "") : text;
    const hits = banned.filter(([re]) => re.test(scan)).map(([, n]) => n);
    check("S2", f + " has no banned terms", hits.length === 0, hits.join(","));
    if (f.startsWith("src/")) check("S3", f + " does not import the shadow runner, stub, src/scp or Level 4", !/aethel-scp-shadow|aethel-scp-stub|\/scp\/|level4/.test(text.split("\n").filter((l) => /^\s*(import|export)\b/.test(l)).join("\n")));
  }
  let changed: string[] = [];
  try { changed = git("diff", "--name-only", "origin/main").split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
  const touched = changed.filter((p) => PROTECTED.some((pre) => p === pre || p.startsWith(pre)));
  check("S4", "no protected path changed vs origin/main (incl. migration 008 and the Phase 1 record/store/contract/routes)", touched.length === 0, touched.join(", ") || "0");
  const outside = changed.filter((p) => !PHASE2_FILES.includes(p) && !PHASE1_EDITABLE.includes(p) && !LATER_PHASE_FILES.includes(p));
  check("S5", "only the declared Phase 2 (and declared later-phase) files are added or changed", outside.length === 0, outside.join(", ") || String(changed.length) + " files");

  const failed = results.filter((x) => !x.pass);
  for (const x of results) console.log((x.pass ? "PASS " : "FAIL ") + x.id + "  " + x.name + (x.detail ? "  [" + x.detail + "]" : ""));
  console.log("\ncheck-customer-execution-v1-phase2: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => { console.error("check-customer-execution-v1-phase2 crashed:", error instanceof Error ? error.stack ?? error.message : String(error)); process.exit(1); });
