/**
 * TEST ONLY. Customer Execution v1, Phase 6 acceptance check: "Run your workload" on Workbench B (/workbench). Covers the
 * pure runner view model (accepted families/sizes read from the server contract, client validation agreeing with the server
 * validator, request builders, submit outcomes incl. 409 duplicate reuse, the error table, the per-click cap, strictly
 * sequential runs that stop on the first error, stage links), a fresh end-to-end flow through the existing route handlers
 * (filesystem backend, throwaway test tenant: submit 201, duplicate 409, run once, run 5, cost via GET, 401, 404, the
 * server's run limit), the additive page edit, the panel's key-handling rules, zero server-side edits, banned terms and
 * file scope. Offline: no network. Writes only to a temporary directory it creates and removes.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase6.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { SIZE_LIMITS } from "../src/lib/aethel-v1/decision-engine";
import { FAMILY_IDS } from "../src/lib/aethel-v1/workloads";
import { SORT_DISTRIBUTIONS, WORKLOAD_LIMITS, validateWorkloadSubmission } from "../src/lib/customer-execution/contract";
import { CPU_RATE_ENV, costViewOf } from "../src/lib/customer-execution/cost";
import { EXECUTION_LIMITS } from "../src/lib/customer-execution/events";
import {
  CLIENT_REQUEST_ID_INPUT_PATTERN, RUNNER_MAX_RUNS_PER_CLICK, RUNNER_PANEL_ID, buildSubmission, clampRunCount, defaultClientRequestId, executeRequest,
  runSequentially, runSummaryOf, runnerErrorMessage, stageLinks, submitOptionsOf, submitOutcomeOf, submitRequest, type BatchResult, type RunStep, type RunSummary, type SubmitForm,
} from "../src/lib/customer-execution/runner-view";

const root = resolve(join(import.meta.dirname, ".."));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") { results.push({ id, name, pass, detail }); }
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});
const msgOf = (o: ReturnType<typeof submitOutcomeOf>): string => o.message;

/** Phase 6 base: main after Phase 5 (PR #148). Pinned so the check keeps working after Phase 6 lands on main. */
const P6_BASE = "4c312053dcea29030813175e28280bcd2569f17b";
const VIEW = "src/lib/customer-execution/runner-view.ts";
const PANEL = "src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx";
const WRAPPER = "src/components/customer-execution/CustomerWorkloadRunner.tsx";
const PAGE = "src/app/workbench/page.tsx";
const DOC = "docs/customer-execution-v1-phase6.md";
const SELF = "scripts/check-customer-execution-v1-phase6.ts";
const PHASE6_FILES = [VIEW, PANEL, WRAPPER, DOC, SELF];
/** Declared edits: +2 lines in the Workbench B page, and allowlist lines in the Phase 1–5 checks. No server-side edit. */
const PHASE6_EDITED = [
  PAGE, "scripts/check-customer-execution-v1.ts", "scripts/check-customer-execution-v1-phase2.ts", "scripts/check-customer-execution-v1-phase3.ts",
  "scripts/check-customer-execution-v1-phase3-1.ts", "scripts/check-customer-execution-v1-phase4.ts", "scripts/check-customer-execution-v1-phase5.ts",
];
/** Later phases (file-scope allowlist only; each later check scans and protects its own files). */
const LATER_PHASE_FILES = [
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
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/app/api/", "reports/", "src/acv/",
  "fixtures/", "README.md", "package.json", "package-lock.json", "tsconfig.tsbuildinfo", "src/lib/aethel-scp-shadow/", "src/lib/aethel-scp-stub/",
  "src/core/", "db/migrations/", "src/lib/customer-execution/contract.ts", "src/lib/customer-execution/record.ts", "src/lib/customer-execution/store.ts",
  "src/lib/customer-execution/service.ts", "src/lib/customer-execution/index.ts", "src/lib/customer-execution/event-store.ts",
  "src/lib/customer-execution/execute.ts", "src/lib/customer-execution/arm-selection.ts", "src/lib/customer-execution/evidence-view.ts",
  "src/lib/customer-execution/http.ts", "src/lib/customer-execution/events.ts", "src/lib/customer-execution/cost.ts",
  "src/components/customer-execution/MeasuredExecutionEvidence.tsx", "src/components/customer-execution/MeasuredCostEvidence.tsx",
  "src/app/workbench/layout.tsx", "src/app/workbench/proof/", "src/app/workbench/acceptance/", "src/app/workbench/convert/", "src/components/aethel-v1/",
];
/** TEST ONLY throwaway tenant key and TEST rate; neither is a real credential or price. */
const KEY = "phase6-test-only-key-0123456789";
const WRONG = "wrong-test-key-0123456789abcdef";
const TEST_RATE = "0.00004";

const form = (over: Partial<SubmitForm> = {}): SubmitForm => ({ family: "int-matmul", size: "64", seed: "7", distribution: "", clientRequestId: "p6-test", ...over });
const fakeSummary = (i: number, verified = true): RunSummary => ({ runIndex: i, state: verified ? "VERIFIED" : "FAILED", verified, arm: "mm-ijk-baseline", mode: "explore", executionMs: 1, meteredCpuMs: 1, outputShort: "x", verifiedRuns: i, runCount: i, chainVerified: true, chainLength: i * 3 });

async function main() {
  // U — options come from the server's own contract code
  const options = submitOptionsOf(FAMILY_IDS, SIZE_LIMITS, SORT_DISTRIBUTIONS, WORKLOAD_LIMITS.maxSeed);
  check("U1", "families, size ranges, int-sort distributions and seed range equal FAMILY_IDS / SIZE_LIMITS / SORT_DISTRIBUTIONS / maxSeed",
    JSON.stringify(options.families.map((f) => [f.id, f.minSize, f.maxSize])) === JSON.stringify(FAMILY_IDS.map((id) => [id, SIZE_LIMITS[id][0], SIZE_LIMITS[id][1]])) &&
    options.families.every((f) => (f.id === "int-sort" ? JSON.stringify(f.distributions) === JSON.stringify(SORT_DISTRIBUTIONS) : f.distributions.length === 0)) && options.maxSeed === WORKLOAD_LIMITS.maxSeed,
    options.families.map((f) => f.id + " " + f.minSize + ".." + f.maxSize).join("; "));
  const grid: SubmitForm[] = [];
  for (const f of options.families) {
    for (const size of [String(f.minSize - 1), String(f.minSize), String(f.maxSize), String(f.maxSize + 1), "64.5", "", "abc"]) grid.push(form({ family: f.id, size }));
    for (const d of ["", "uniform", "few-unique", "nearly-sorted", "bogus"]) grid.push(form({ family: f.id, size: String(f.minSize), distribution: d }));
  }
  for (const seed of ["0", "4294967295", "4294967296", "-1", "1e3", " 7 "]) grid.push(form({ seed }));
  for (const rid of ["ok-1", "-bad", "a".repeat(80), "a".repeat(81), "has space", "x.y_z-1"]) grid.push(form({ clientRequestId: rid }));
  grid.push(form({ family: "unknown-family" }));
  const disagree = grid.filter((g) => {
    const c = buildSubmission(g, options);
    if (c.ok) return !validateWorkloadSubmission(JSON.parse(c.json)).ok;
    const raw = { contract_version: "aethel.workload/1", client_request_id: g.clientRequestId.trim(), workload: { family: g.family, size: Number(g.size), seed: Number(g.seed), ...(g.distribution ? { distribution: g.distribution } : {}) }, label: "Submitted from Workbench B" };
    return validateWorkloadSubmission(raw).ok && /^[0-9]+$/.test(g.size.trim()) && /^[0-9]+$/.test(g.seed.trim());
  });
  check("U2", "client validation agrees with validateWorkloadSubmission on " + grid.length + " forms (client-accepted => server-accepted; no client rejection of a server-valid body)", disagree.length === 0, disagree.map((d) => JSON.stringify(d)).join(" | ").slice(0, 400));
  const okB = buildSubmission(form(), options);
  check("U3", "a valid form builds the exact aethel.workload/1 body", okB.ok && JSON.stringify(okB.body) === JSON.stringify({ contract_version: "aethel.workload/1", client_request_id: "p6-test", workload: { family: "int-matmul", size: 64, seed: 7 }, label: "Submitted from Workbench B" }));
  const ids = [defaultClientRequestId("int-matmul", "64", "7", ""), defaultClientRequestId("int-sort", "100000", "4294967295", "nearly-sorted"), defaultClientRequestId("int-matmul", " 6 4", "7", "")];
  check("U4", "default request ids are valid and readable", ids.every((i) => CLIENT_REQUEST_ID_INPUT_PATTERN.test(i)) && ids[0] === "wb-int-matmul-n64-s7", ids.join(", "));

  const sr = submitRequest("{}", KEY), er = executeRequest("wl-" + "a".repeat(32), KEY);
  check("U5", "request builders: same-origin URLs, POST, key only in the Authorization header, no-store, credentials omitted, execute body empty",
    sr.url === "/api/v1/workloads" && er.url === "/api/v1/workloads/wl-" + "a".repeat(32) + "/execute" && sr.init.method === "POST" && er.init.method === "POST" &&
    sr.init.headers.Authorization === "Bearer " + KEY && er.init.headers.Authorization === "Bearer " + KEY && !sr.url.includes(KEY) && !er.url.includes(KEY) && sr.init.body === "{}" && er.init.body === undefined &&
    sr.init.cache === "no-store" && er.init.cache === "no-store" && sr.init.credentials === "omit" && er.init.credentials === "omit");

  const wid = "wl-" + "b".repeat(32);
  const o201 = submitOutcomeOf(201, { ok: true, workload_id: wid }), o409 = submitOutcomeOf(409, { ok: false, code: "DUPLICATE_WORKLOAD", workload_id: wid }), o409n = submitOutcomeOf(409, { ok: false, code: "DUPLICATE_WORKLOAD" });
  check("U6", "submit outcomes: 201 created; 409 duplicate with id is reused (not an error); 409 without id explains what happened", o201.kind === "created" && o201.workloadId === wid && o409.kind === "duplicate" && o409.workloadId === wid && /existing id/.test(o409.message) && o409n.kind === "error" && /did not include the workload id/.test(o409n.message));
  const table: [number | "network", Json, RegExp][] = [
    [400, { code: "INVALID_SUBMISSION", problems: ["workload.size must be an integer in 8..320 for int-matmul"] }, /^400 Bad request: workload\.size/],
    [400, { code: "INVALID_ID" }, /^400 Bad request/], [401, { code: "UNAUTHENTICATED" }, /^401 .*raw key/], [404, { code: "NOT_FOUND" }, /^404 /],
    [409, { code: "RUN_LIMIT_REACHED" }, /^409 Run limit/], [409, { code: "EXECUTION_CONFLICT" }, /^409 Conflict: another run/], [409, { code: "DUPLICATE_WORKLOAD" }, /^409 Already exists/],
    [422, { code: "INTEGRITY_FAILED" }, /^422 /], [429, {}, /^429 /], [503, { code: "STORE_UNAVAILABLE" }, /^503 /], ["network", {}, /^Network error/],
  ];
  const badRows = table.filter(([s, b, re]) => !re.test(runnerErrorMessage(s, b)));
  check("U7", "error table: 400, 401, 404, 409 (duplicate, run limit, conflict), 422, 429, 503 and network map to clear messages without the key", badRows.length === 0 && table.every(([s, b]) => !runnerErrorMessage(s, b).includes(KEY)), badRows.map((r) => String(r[0])).join(","));
  check("U8", "per-click cap: clampRunCount keeps 1.." + RUNNER_MAX_RUNS_PER_CLICK, RUNNER_MAX_RUNS_PER_CLICK === 5 && clampRunCount(0) === 1 && clampRunCount(-3) === 1 && clampRunCount(3.9) === 3 && clampRunCount(99) === 5 && clampRunCount(Number.NaN) === 1 && clampRunCount(Infinity) === 1);

  let active = 0, maxActive = 0, calls = 0;
  const fake = (failAt: number | null, unverifiedAt: number | null) => async (): Promise<RunStep> => {
    calls += 1; active += 1; maxActive = Math.max(maxActive, active);
    await new Promise((r) => setTimeout(r, 2));
    active -= 1;
    if (failAt !== null && calls === failAt) return { ok: false, message: "boom" };
    return { ok: true, summary: fakeSummary(calls, !(unverifiedAt !== null && calls === unverifiedAt)) };
  };
  calls = 0; const b99 = await runSequentially(99, fake(null, null)); const n99 = calls;
  calls = 0; const bErr = await runSequentially(5, fake(2, null)); const nErr = calls;
  calls = 0; const bUnv = await runSequentially(5, fake(null, 3)); const nUnv = calls;
  check("U9", "runSequentially: strictly sequential (max 1 in flight), never beyond the cap, stops on the first error and on the first unverified run",
    maxActive === 1 && n99 === 5 && b99.completed === 5 && b99.stoppedReason === null && nErr === 2 && bErr.completed === 1 && bErr.stoppedReason === "boom" && nUnv === 3 && bUnv.completed === 3 && /not verified/.test(bUnv.stoppedReason ?? ""));
  const links = stageLinks(wid);
  check("U10", "stage links: proof panel, acceptance and convert with the workload id only; an invalid id gives no links",
    JSON.stringify(links.map((l) => l.href)) === JSON.stringify(["/workbench/proof?workload=" + wid + "#measured-execution-evidence", "/workbench/acceptance?workload=" + wid, "/workbench/convert?workload=" + wid]) && stageLinks("not-an-id").length === 0 && links.every((l) => !l.href.includes(KEY)));

  // F — fresh end-to-end flow through the existing route handlers (filesystem backend, throwaway test tenant)
  const tmp = mkdtempSync(join(tmpdir(), "cust-exec-p6-"));
  const saved = { keys: process.env.AETHEL_TENANT_KEYS, rootDir: process.env.AETHEL_HF_MEMORY_ROOT, backend: process.env.SHIYAN_STORAGE_BACKEND, rate: process.env[CPU_RATE_ENV] };
  try {
    process.env.AETHEL_HF_MEMORY_ROOT = tmp;
    process.env.SHIYAN_STORAGE_BACKEND = "filesystem";
    process.env.AETHEL_TENANT_KEYS = JSON.stringify({ "p6-test-tenant": createHash("sha256").update(KEY).digest("hex") });
    process.env[CPU_RATE_ENV] = TEST_RATE;
    const collection = await import("../src/app/api/v1/workloads/route");
    const item = await import("../src/app/api/v1/workloads/[id]/route");
    const exec = await import("../src/app/api/v1/workloads/[id]/execute/route");
    const call = async (url: string, init: { readonly method: "POST" | "GET"; readonly headers: Readonly<Record<string, string>>; readonly body?: string }, id?: string) => {
      const req = new Request("http://localhost" + url, { method: init.method, headers: { ...init.headers }, body: init.body });
      const res = url === "/api/v1/workloads" ? await collection.POST(req) : url.endsWith("/execute") ? await exec.POST(req, { params: Promise.resolve({ id: id ?? "" }) }) : await item.GET(req, { params: Promise.resolve({ id: id ?? "" }) });
      return { status: res.status, body: (await res.json()) as unknown };
    };
    const built = buildSubmission(form({ clientRequestId: defaultClientRequestId("int-matmul", "64", "7", "") }), options);
    if (!built.ok) throw new Error("form did not build");
    const s1r = submitRequest(built.json, KEY);
    const s1 = await call(s1r.url, s1r.init);
    const o1 = submitOutcomeOf(s1.status, s1.body);
    check("F1", "submit from the panel's exact request: 201 created", s1.status === 201 && o1.kind === "created", String(s1.status));
    const id = o1.kind === "error" ? "" : o1.workloadId;
    const s2 = await call(s1r.url, s1r.init);
    const o2 = submitOutcomeOf(s2.status, s2.body);
    check("F2", "same request again: 409 DUPLICATE_WORKLOAD with the same workload id, handled as reuse", s2.status === 409 && o2.kind === "duplicate" && o2.workloadId === id);
    const runOnce = (wl: string, key = KEY) => async (): Promise<RunStep> => {
      const rq = executeRequest(wl, key);
      const r = await call(rq.url, rq.init, wl);
      if (r.status !== 201) return { ok: false, message: runnerErrorMessage(r.status, r.body) };
      const sm = runSummaryOf(r.body);
      return sm ? { ok: true, summary: sm } : { ok: false, message: "not a run record" };
    };
    const one = await runSequentially(1, runOnce(id));
    check("F3", "run once: VERIFIED, arm/mode/execution ms/metered CPU ms/output sha shown, chain length 3", one.completed === 1 && one.summaries[0].verified && one.summaries[0].state === "VERIFIED" && one.summaries[0].mode !== null && typeof one.summaries[0].executionMs === "number" && typeof one.summaries[0].meteredCpuMs === "number" && one.summaries[0].outputShort === "92f4c50f…15a6" && one.summaries[0].chainLength === 3 && one.summaries[0].chainVerified);
    const five = await runSequentially(99, runOnce(id));
    check("F4", "run N at the cap: exactly 5 more runs, all VERIFIED, chain grows 6, 9, … 18", five.completed === 5 && five.stoppedReason === null && five.summaries.every((s) => s.verified) && JSON.stringify(five.summaries.map((s) => s.chainLength)) === JSON.stringify([6, 9, 12, 15, 18]) && five.summaries[4].verifiedRuns === 6);
    const gq = await call("/api/v1/workloads/" + id, { method: "GET", headers: { Authorization: "Bearer " + KEY } }, id);
    const cv = costViewOf(gq.body);
    check("F5", "refresh GET: cost at the configured (TEST) rate, 6 verified runs, best arm with status", gq.status === 200 && cv.ok && cv.view.verifiedRuns === 6 && cv.view.rate.usdPerCpuSecond === 0.00004 && cv.view.total.costUsd !== null && cv.view.latest?.costUsd !== null && !!cv.view.arms?.bestArm);
    const bad = await call(s1r.url, submitRequest(built.json, WRONG).init);
    const badRun = await runSequentially(3, runOnce(id, WRONG));
    check("F6", "wrong key: submit 401 and run 401 (stops after the first call)", bad.status === 401 && /^401/.test(msgOf(submitOutcomeOf(bad.status, bad.body))) && badRun.completed === 0 && /^401/.test(badRun.stoppedReason ?? ""));
    const nf = await runSequentially(1, runOnce("wl-" + "0".repeat(32)));
    check("F7", "unknown workload id: run gives 404", /^404/.test(nf.stoppedReason ?? ""));
    const badSize = await call(s1r.url, { ...s1r.init, body: JSON.stringify({ ...JSON.parse(built.json), client_request_id: "p6-bad", workload: { family: "int-matmul", size: 9999, seed: 1 } }) });
    check("F8", "server-side 400 INVALID_SUBMISSION is shown with the server's problem text", badSize.status === 400 && /^400 Bad request: workload\.size/.test(msgOf(submitOutcomeOf(badSize.status, badSize.body))));
    const small = buildSubmission(form({ size: "8", clientRequestId: "p6-run-limit" }), options);
    if (!small.ok) throw new Error("small form did not build");
    const smRes = await call("/api/v1/workloads", submitRequest(small.json, KEY).init);
    const smallId = String(obj(smRes.body).workload_id);
    let total = 0;
    let last: BatchResult | null = null;
    for (let i = 0; i < 12 && total <= EXECUTION_LIMITS.maxRunsPerWorkload; i++) { last = await runSequentially(5, runOnce(smallId)); total += last.completed; if (last.stoppedReason) break; }
    check("F9", "the server's run limit (" + EXECUTION_LIMITS.maxRunsPerWorkload + " runs per workload) stops a batch with a clear 409 message", smRes.status === 201 && total === EXECUTION_LIMITS.maxRunsPerWorkload && /^409 Run limit/.test(last?.stoppedReason ?? ""), total + " runs");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    if (saved.keys === undefined) delete process.env.AETHEL_TENANT_KEYS; else process.env.AETHEL_TENANT_KEYS = saved.keys;
    if (saved.rootDir === undefined) delete process.env.AETHEL_HF_MEMORY_ROOT; else process.env.AETHEL_HF_MEMORY_ROOT = saved.rootDir;
    if (saved.backend === undefined) delete process.env.SHIYAN_STORAGE_BACKEND; else process.env.SHIYAN_STORAGE_BACKEND = saved.backend;
    if (saved.rate === undefined) delete process.env[CPU_RATE_ENV]; else process.env[CPU_RATE_ENV] = saved.rate;
  }

  // P — page placement and panel source rules
  const page = readFileSync(join(root, PAGE), "utf8");
  const before = git("show", P6_BASE + ":" + PAGE).split("\n");
  const after = page.replace(/\n$/, "").split("\n");
  let j = 0;
  for (const line of after) if (j < before.length && line === before[j]) j++;
  const mountIdx = after.findIndex((l) => l.includes("<CustomerWorkloadRunner />"));
  const mainClose = after.findIndex((l) => l.includes("</main>"));
  check("P1", PAGE + ": additive only (every base line kept in order), exactly +2 lines (import + mount), mounted as the last block of <main>", j === before.length && after.length - before.length === 2 && mountIdx > 0 && mainClose === mountIdx + 1 && page.includes('import { CustomerWorkloadRunner } from "@/components/customer-execution/CustomerWorkloadRunner";'));
  let layoutSame = false;
  try { layoutSame = git("diff", "--name-only", P6_BASE, "--", "src/app/workbench/layout.tsx") === ""; } catch { layoutSame = false; }
  check("P2", "src/app/workbench/layout.tsx (wraps every /workbench/* route) is unchanged", layoutSame);
  const panel = readFileSync(join(root, PANEL), "utf8");
  const wrapper = readFileSync(join(root, WRAPPER), "utf8");
  const view = readFileSync(join(root, VIEW), "utf8");
  check("P3", "key input: type=password, autoComplete=off, no name attribute; forms prevent native submit; Clear wipes the key",
    /type="password"/.test(panel) && !/\sname=/.test(panel) && (panel.match(/autoComplete="off"/g) ?? []).length >= 5 && panel.includes("e.preventDefault()") && /function clear\(\)\s*\{\s*setTenantKey\(""\)/.test(panel));
  // P4 narrowed by Phase 6.1: the panel may write the address bar with history.replaceState, but only to carry the workload id
  // (urlWithWorkloadId); storage, cookies, console, pushState and location.href writes stay forbidden.
  check("P4", "key held in React state only: no browser storage, cookies, console, pushState or location.href writes; the only address-bar write is the id-only replaceState (Phase 6.1)",
    !/localStorage|sessionStorage|document\.cookie|console\.|history\.pushState|location\.href\s*=/.test(panel + view) && panel.includes('useState("")') &&
    (panel.match(/history\.replaceState\(/g) ?? []).length <= 1 && ((panel.match(/history\.replaceState\(/g) ?? []).length === 0 || (panel.includes("urlWithWorkloadId(window.location.href, id)") && !/replaceState\([^)]*(tenantKey|key)/.test(panel))));
  check("P5", "requests only via the builders (submit, execute, evidence GET): exactly 3 fetch calls, no literal URL", (panel.match(/fetch\(/g) ?? []).length === 3 && panel.includes("submitRequest(") && panel.includes("executeRequest(") && panel.includes("evidenceRequest(") && !/fetch\(["'\x60]/.test(panel));
  check("P6", "no double submit or loop: ref guard + disabled while in flight; run count select capped at RUNNER_MAX_RUNS_PER_CLICK; runs via runSequentially",
    panel.includes("if (inFlight.current) return;") && (panel.match(/disabled=\{busy/g) ?? []).length >= 3 && panel.includes("length: RUNNER_MAX_RUNS_PER_CLICK }") && panel.includes("runSequentially(runCount"));
  check("P7", "links: stage links with the id only, full pipeline, boundary strip (7 lines), human decision stated, panel id", panel.includes("stageLinks(workloadId)") && panel.includes("PIPELINE_LINKS.map") && panel.includes("COST_BOUNDARY_LINES.map") && panel.includes("Conversion stays a human decision") && RUNNER_PANEL_ID === "run-your-workload");
  check("P8", "reuses the Phase 4/5 view models (evidence-view, cost) instead of duplicating them", panel.includes("costViewOf(") && view.includes("evidenceViewOf(") && panel.includes("formatUsd(") && !/function evidenceViewOf|function costViewOf|function errorMessage/.test(panel + view));
  check("P9", "client bundle never imports the workload engine or server modules; the server wrapper reads the contract and is not a client component",
    !/aethel-v1|customer-execution\/contract|event-store|\/store"|node:|tenant-auth|process\.env/.test(panel + view) && !/"use client"/.test(wrapper) && wrapper.includes("SIZE_LIMITS") && wrapper.includes("FAMILY_IDS") && /^"use client";/.test(panel));

  // B — no server-side change, no billing
  let changed: string[] = [];
  try { changed = git("diff", "--name-only", P6_BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
  const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
  check("B1", "zero server-side edits: no API route, no existing customer-execution module, no migration (no 010)", !changed.some((p) => !isPhase9Approved(p) && (p.startsWith("src/app/api/") || (p.startsWith("src/lib/customer-execution/") && p !== VIEW) || p.startsWith("db/"))) && !readdirSync(join(root, "db/migrations")).some((m) => m.startsWith("010") && m !== "010_shiyan_customer_byob_runners.sql"));
  check("B2", "no payment, invoice or billing write in Phase 6 code", !/stripe|createInvoice|charge\(|INSERT/i.test(panel + view + wrapper));

  // S — static scope rules
  const banned: [RegExp, string][] = [[/\bLayer\b/, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"], [/silicon/i, "silicon"]];
  const boundaryLine = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
  for (const f of [VIEW, PANEL, WRAPPER, DOC, SELF]) {
    let text = "";
    try { text = readFileSync(join(root, f), "utf8"); } catch { check("S1", f + " exists", false); continue; }
    const scan = (f === SELF ? text.replace(/const banned[^\n]*\n/, "") : text).split("\n").filter((l) => !boundaryLine.test(l)).join("\n");
    const hits = banned.filter(([re]) => re.test(scan)).map(([, n]) => n);
    check("S1", f + " has no banned terms (boundary-strip lines excepted)", hits.length === 0, hits.join(","));
  }
  const pageAdded = after.filter((l) => !before.includes(l)).join("\n");
  check("S1b", PAGE + " added lines have no banned terms and no 4D-SCP import", !banned.some(([re]) => re.test(pageAdded)) && !/scp/i.test(pageAdded));
  const touched = changed.filter((p) => !isPhase9Approved(p) && PROTECTED.some((pre) => p === pre || p.startsWith(pre)));
  check("S2", "no protected path changed (Phase 1–5 modules and pages, workbench layout, API routes, migrations, sealed areas)", touched.length === 0, touched.join(", ") || "0");
  const outside = changed.filter((p) => !PHASE6_FILES.includes(p) && !PHASE6_EDITED.includes(p) && !LATER_PHASE_FILES.includes(p));
  check("S3", "only the declared Phase 6 files are added or changed", outside.length === 0, outside.join(", ") || String(changed.length) + " files");

  const failed = results.filter((x) => !x.pass);
  for (const x of results) console.log((x.pass ? "PASS " : "FAIL ") + x.id + "  " + x.name + (x.detail ? "  [" + x.detail + "]" : ""));
  console.log("\ncheck-customer-execution-v1-phase6: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => { console.error("check-customer-execution-v1-phase6 crashed:", error instanceof Error ? error.stack ?? error.message : String(error)); process.exit(1); });
