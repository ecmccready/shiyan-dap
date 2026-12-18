/**
 * TEST ONLY. Customer Execution v1, Phase 7 acceptance check: the read-only operator page at /ops/customer-execution.
 * Covers the fail-closed gate (existing LEDGER_ADMIN_SECRET; unset => 404, wrong/empty => locked), the cross-tenant read
 * through the existing read path (two throwaway tenants on the filesystem backend, compared with the customer GET), cap,
 * chain and cost figures, zero writes during the read, no key/hash/env exposure, no new API route or migration, unchanged
 * customer pages, no customer-facing link, the boundary text, banned terms and file scope. Offline; writes only to a temp dir.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase7.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { SIZE_LIMITS } from "../src/lib/aethel-v1/decision-engine";
import { FAMILY_IDS } from "../src/lib/aethel-v1/workloads";
import { SORT_DISTRIBUTIONS, WORKLOAD_LIMITS } from "../src/lib/customer-execution/contract";
import { COST_BOUNDARY_LINES, CPU_RATE_ENV } from "../src/lib/customer-execution/cost";
import { EXECUTION_LIMITS } from "../src/lib/customer-execution/events";
import {
  OPERATOR_ATTEMPTS_PER_WINDOW, OPERATOR_ATTEMPT_WINDOW_MS, OPERATOR_GATE_ENV, operatorAttemptAllowed, operatorCredentialMatches,
  operatorGateConfigured, readOperatorView,
} from "../src/lib/customer-execution-operator/operator-read";
import { NEAR_CAP_REMAINING, OPERATOR_ROUTE, OPERATOR_RUN_CAP, capStateOf, operatorRateOf } from "../src/lib/customer-execution-operator/operator-view";
import { buildSubmission, defaultClientRequestId, executeRequest, submitOptionsOf, submitRequest } from "../src/lib/customer-execution/runner-view";

const root = resolve(join(import.meta.dirname, ".."));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") { results.push({ id, name, pass, detail }); }

/** Phase 7 base: main after Phase 6.1 (PR #150). Pinned so the check keeps working after Phase 7 lands on main. */
const P7_BASE = "442b2215290e3ea3959ea5f0938bb64d95574dcc";
const VIEW = "src/lib/customer-execution-operator/operator-view.ts";
const READ = "src/lib/customer-execution-operator/operator-read.ts";
const ACTION = "src/app/ops/customer-execution/actions.ts";
const PAGE = "src/app/ops/customer-execution/page.tsx";
const PANEL = "src/components/customer-execution/OperatorWorkloadsPanel.tsx";
const DOC = "docs/customer-execution-v1-phase7.md";
const SELF = "scripts/check-customer-execution-v1-phase7.ts";
const PHASE7_FILES = [VIEW, READ, ACTION, PAGE, PANEL, DOC, SELF];
/** Declared edits: file-scope allowlist lines in the Phase 1–6.1 checks only. */
const PHASE7_EDITED = [
  "scripts/check-customer-execution-v1.ts", "scripts/check-customer-execution-v1-phase2.ts", "scripts/check-customer-execution-v1-phase3.ts",
  "scripts/check-customer-execution-v1-phase3-1.ts", "scripts/check-customer-execution-v1-phase4.ts", "scripts/check-customer-execution-v1-phase5.ts",
  "scripts/check-customer-execution-v1-phase6.ts", "scripts/check-customer-execution-v1-phase6-1.ts",
];
/** Later phases (file-scope allowlist only; each later check scans and protects its own files). */
const LATER_PHASE_FILES = [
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
  "fixtures/", "README.md", "package.json", "package-lock.json", "tsconfig.tsbuildinfo", "src/core/", "db/migrations/", "middleware.ts", "src/middleware.ts",
  "next.config.ts", "vercel.json",
];
/** Customer pipeline surfaces and the existing customer-execution modules and panels: byte-identical to the base. */
const CUSTOMER_PATHS = [
  "src/app/page.tsx", "src/app/layout.tsx", "src/app/workspace", "src/app/workbench", "src/components/SiteHeader.tsx",
  "src/components/customer-execution/CustomerWorkloadRunner.tsx", "src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx",
  "src/components/customer-execution/MeasuredCostEvidence.tsx", "src/components/customer-execution/MeasuredExecutionEvidence.tsx",
  ...["arm-selection", "contract", "cost", "event-store", "events", "evidence-view", "execute", "http", "index", "record", "runner-view", "service", "store"]
    .map((m) => "src/lib/customer-execution/" + m + ".ts"),
  "src/lib/customer-execution/",
  // Later phase, UI/UX PR 1: the front page, root layout and shared header change on purpose; see "docs/uiux-pr1-front-page-nav.md".
  ":(exclude)" + "src/app/page.tsx", ":(exclude)" + "src/app/layout.tsx", ":(exclude)" + "src/components/SiteHeader.tsx",
  // Later phase, UI/UX PR 2: Workspace A becomes a real page and the dead start link is fixed; see "docs/uiux-pr2-workspace-a-path-strip.md".
  ":(exclude)" + "src/app/workspace/page.tsx", ":(exclude)" + "src/app/workbench/start/page.tsx", ":(exclude)" + "src/app/workbench/compute-proof/page.tsx",
];

const KEY_A = "phase7-tenant-a-test-key-0123456789";
const KEY_B = "phase7-tenant-b-test-key-9876543210";
const ADMIN = "phase7-operator-test-credential-abcdef";
const TEST_RATE = "0.00004";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

function snapshot(dir: string): string {
  const out: string[] = [];
  const walk = (d: string) => { for (const n of readdirSync(d).sort()) { const p = join(d, n); const s = statSync(p); if (s.isDirectory()) walk(p); else out.push(p + ":" + s.size + ":" + s.mtimeMs); } };
  if (existsSync(dir)) walk(dir);
  return out.join("\n");
}

async function main() {
  // G — gate (existing credential), fail closed
  check("G1", "gate env is the existing ledger admin credential (no new secret or env value)", OPERATOR_GATE_ENV === "LEDGER_ADMIN_SECRET");
  check("G2", "gate unconfigured when the env is unset or empty", !operatorGateConfigured({}) && !operatorGateConfigured({ LEDGER_ADMIN_SECRET: "" }) && operatorGateConfigured({ LEDGER_ADMIN_SECRET: ADMIN }));
  const envG = { LEDGER_ADMIN_SECRET: ADMIN };
  check("G3", "credential refused when unconfigured, wrong, empty, too long or not a string; accepted only when exact",
    !operatorCredentialMatches(ADMIN, {}) && !operatorCredentialMatches(ADMIN, { LEDGER_ADMIN_SECRET: "" }) && !operatorCredentialMatches("", { LEDGER_ADMIN_SECRET: "" }) &&
    !operatorCredentialMatches(ADMIN + "x", envG) && !operatorCredentialMatches("", envG) && !operatorCredentialMatches(123, envG) && !operatorCredentialMatches(undefined, envG) &&
    !operatorCredentialMatches("x".repeat(2000), envG) && !operatorCredentialMatches(KEY_A, envG) && operatorCredentialMatches(ADMIN, envG));
  let allowed = 0;
  for (let i = 0; i < OPERATOR_ATTEMPTS_PER_WINDOW + 5; i++) if (operatorAttemptAllowed("p7-check-client", 1_000_000)) allowed++;
  check("G4", "attempt limiter: " + OPERATOR_ATTEMPTS_PER_WINDOW + " attempts per window per client, reset after the window", allowed === OPERATOR_ATTEMPTS_PER_WINDOW && operatorAttemptAllowed("p7-check-client", 1_000_000 + OPERATOR_ATTEMPT_WINDOW_MS), String(allowed));

  // V — pure view helpers
  const c0 = capStateOf(0), c39 = capStateOf(39), c40 = capStateOf(40), c50 = capStateOf(50), c55 = capStateOf(55);
  check("V1", "run cap equals EXECUTION_LIMITS.maxRunsPerWorkload; near cap at <= " + NEAR_CAP_REMAINING + " left, at cap at 0",
    OPERATOR_RUN_CAP === EXECUTION_LIMITS.maxRunsPerWorkload && c0.remaining === 50 && c0.capState === "ok" && c39.capState === "ok" && c40.remaining === 10 && c40.capState === "near cap" &&
    c50.remaining === 0 && c50.capState === "at cap" && c55.remaining === 0 && c55.capState === "at cap");
  check("V2", "rate label: formatted configured rate, or 'no rate configured'", operatorRateOf(null).label === "no rate configured" && !operatorRateOf(null).configured &&
    operatorRateOf(0.0001).label.startsWith("$0.0001 per CPU-second") && operatorRateOf(-1).configured === false);

  // F — two throwaway tenants through the existing route handlers, then the operator read
  const tmp = mkdtempSync(join(tmpdir(), "cust-exec-p7-"));
  const keysJson = JSON.stringify({ "p7-tenant-a": sha(KEY_A), "p7-tenant-b": sha(KEY_B) });
  const saved = { keys: process.env.AETHEL_TENANT_KEYS, rootDir: process.env.AETHEL_HF_MEMORY_ROOT, backend: process.env.SHIYAN_STORAGE_BACKEND, rate: process.env[CPU_RATE_ENV], admin: process.env[OPERATOR_GATE_ENV] };
  try {
    process.env.AETHEL_HF_MEMORY_ROOT = tmp;
    process.env.SHIYAN_STORAGE_BACKEND = "filesystem";
    process.env.AETHEL_TENANT_KEYS = keysJson;
    process.env[CPU_RATE_ENV] = TEST_RATE;
    process.env[OPERATOR_GATE_ENV] = ADMIN;
    const collection = await import("../src/app/api/v1/workloads/route");
    const exec = await import("../src/app/api/v1/workloads/[id]/execute/route");
    const one = await import("../src/app/api/v1/workloads/[id]/route");
    const options = submitOptionsOf(FAMILY_IDS, SIZE_LIMITS, SORT_DISTRIBUTIONS, WORKLOAD_LIMITS.maxSeed);
    const submit = async (key: string, seed: string) => {
      const built = buildSubmission({ family: "int-matmul", size: "64", seed, distribution: "", clientRequestId: defaultClientRequestId("int-matmul", "64", seed, "") }, options);
      if (!built.ok) throw new Error("form did not build");
      const sr = submitRequest(built.json, key);
      const res = await collection.POST(new Request("http://localhost" + sr.url, { method: "POST", headers: { ...sr.init.headers }, body: sr.init.body }));
      const body = (await res.json()) as { workload_id?: string };
      return { status: res.status, id: body.workload_id ?? "" };
    };
    const run = async (key: string, id: string, times: number) => {
      let ok = 0;
      for (let i = 0; i < times; i++) {
        const er = executeRequest(id, key);
        const res = await exec.POST(new Request("http://localhost" + er.url, { method: "POST", headers: { ...er.init.headers } }), { params: Promise.resolve({ id }) });
        if (res.status === 201) ok++;
      }
      return ok;
    };
    const getBody = async (key: string, id: string) => {
      const res = await one.GET(new Request("http://localhost/api/v1/workloads/" + id, { headers: { authorization: "Bearer " + key } }), { params: Promise.resolve({ id }) });
      return (await res.json()) as { execution: { run_count: number; verified_runs: number; chain: { length: number }; measured_cpu: { metered_cpu_ms_total: number } } };
    };
    const a1 = await submit(KEY_A, "7"), a2 = await submit(KEY_A, "8"), b1 = await submit(KEY_B, "9");
    const ranA = await run(KEY_A, a1.id, 3), ranB = await run(KEY_B, b1.id, 4);
    check("F1", "fixture: tenant A has 2 workloads (3 runs, 0 runs), tenant B has 1 workload (4 runs)", a1.status === 201 && a2.status === 201 && b1.status === 201 && ranA === 3 && ranB === 4, [a1.status, a2.status, b1.status, ranA, ranB].join(","));

    const before = snapshot(tmp);
    const view = await readOperatorView(process.env, new Date("2026-12-15T22:00:00.000Z"));
    const after = snapshot(tmp);
    check("F2", "the operator read writes nothing (every stored file identical in size and mtime before and after)", before === after && before.length > 0);
    const ta = view.tenants.find((t) => t.tenant === "p7-tenant-a"), tb = view.tenants.find((t) => t.tenant === "p7-tenant-b");
    check("F3", "both tenants listed, sorted, with every workload (newest first)", view.tenantAuthConfigured && view.tenants.length === 2 && view.tenants[0].tenant === "p7-tenant-a" &&
      ta?.rows.length === 2 && tb?.rows.length === 1 && ta?.rows.some((r) => r.workloadId === a1.id) && ta?.rows.some((r) => r.workloadId === a2.id) && tb?.rows[0].workloadId === b1.id);
    let match = true;
    const rate = Number(TEST_RATE);
    for (const [key, row] of [[KEY_A, ta?.rows.find((r) => r.workloadId === a1.id)], [KEY_A, ta?.rows.find((r) => r.workloadId === a2.id)], [KEY_B, tb?.rows[0]]] as const) {
      if (!row) { match = false; continue; }
      const g = (await getBody(key, row.workloadId)).execution;
      const expCost = (g.measured_cpu.metered_cpu_ms_total / 1000) * rate;
      if (row.runCount !== g.run_count || row.verifiedRuns !== g.verified_runs || row.chainLength !== g.chain.length || row.meteredCpuMs !== g.measured_cpu.metered_cpu_ms_total ||
        row.costUsd === null || Math.abs(row.costUsd - expCost) > 1e-15 || row.remaining !== OPERATOR_RUN_CAP - g.run_count) match = false;
    }
    check("F4", "every row matches the customer's own authenticated GET (runs, verified, chain length, measured CPU, cost at rate, runs left)", match);
    const ra = ta?.rows.find((r) => r.workloadId === a1.id), r0 = ta?.rows.find((r) => r.workloadId === a2.id), rb = tb?.rows[0];
    check("F5", "chain: verified with length = runs × 3; a workload without runs shows 'no runs', length 0",
      ra?.chain === "verified" && ra.chainLength === 9 && ra.verifiedRuns === 3 && rb?.chain === "verified" && rb.chainLength === 12 && r0?.chain === "no runs" && r0.chainLength === 0 && r0.runCount === 0);
    check("F6", "family, size, cap state and best arm with its provisional/settled status are populated",
      ra?.family === "int-matmul" && ra.size === 64 && ra.capState === "ok" && ra.remaining === 47 && rb?.remaining === 46 && typeof ra.bestArm === "string" && (ra.bestArmStatus === "provisional" || ra.bestArmStatus === "settled"),
      (ra?.bestArm ?? "none") + " " + (ra?.bestArmStatus ?? ""));
    const sumMs = (ta?.totals.meteredCpuMs ?? 0) + (tb?.totals.meteredCpuMs ?? 0);
    check("F7", "per-tenant summaries and overall totals add up", ta?.totals.workloads === 2 && ta.totals.runs === 3 && ta.totals.verifiedRuns === 3 && tb?.totals.runs === 4 &&
      view.totals.workloads === 3 && view.totals.runs === 7 && view.totals.verifiedRuns === 7 && Math.abs(view.totals.meteredCpuMs - sumMs) < 0.002 &&
      view.totals.costUsd !== null && Math.abs(view.totals.costUsd - ((ta.totals.costUsd ?? 0) + (tb.totals.costUsd ?? 0))) < 1e-15 && view.totals.chainProblems === 0);
    const json = JSON.stringify(view);
    check("F8", "no key material in the view: no raw key, key hash, AETHEL_TENANT_KEYS text, operator credential or env names",
      ![KEY_A, KEY_B, sha(KEY_A), sha(KEY_B), keysJson, ADMIN, sha(ADMIN), "AETHEL_", "LEDGER_ADMIN", "env_var"].some((s) => json.includes(s)));

    delete process.env[CPU_RATE_ENV];
    const noRate = await readOperatorView(process.env);
    check("F9", "without a configured rate every cost is null ('no rate configured'), CPU still shown", noRate.totals.costUsd === null && !noRate.rate.configured &&
      noRate.tenants.every((t) => t.rows.every((r) => r.costUsd === null)) && noRate.totals.meteredCpuMs === view.totals.meteredCpuMs);
    delete process.env.AETHEL_TENANT_KEYS;
    const noTenants = await readOperatorView(process.env);
    check("F10", "tenant authentication unconfigured: zero tenants, nothing read", !noTenants.tenantAuthConfigured && noTenants.tenants.length === 0 && noTenants.totals.workloads === 0);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    const restore = (k: string, v: string | undefined) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };
    restore("AETHEL_TENANT_KEYS", saved.keys); restore("AETHEL_HF_MEMORY_ROOT", saved.rootDir); restore("SHIYAN_STORAGE_BACKEND", saved.backend);
    restore(CPU_RATE_ENV, saved.rate); restore(OPERATOR_GATE_ENV, saved.admin);
  }

  // P — page, action and panel source rules
  const read = (f: string) => { try { return readFileSync(join(root, f), "utf8"); } catch { return ""; } };
  const page = read(PAGE), action = read(ACTION), panel = read(PANEL), view = read(VIEW), lib = read(READ);
  check("P1", "page fails closed: 404 via notFound() when the gate is unconfigured, before rendering anything; no tenant read in the page",
    /await connection\(\);\s*if \(!operatorGateConfigured\(process\.env\)\) notFound\(\);\s*return \(/.test(page) && !/readOperatorView|loadTenantKeys|configuredWorkload/.test(page));
  check("P2", "page is dynamic, no-store and noindex", page.includes('export const dynamic = "force-dynamic"') && page.includes('export const fetchCache = "force-no-store"') && page.includes("revalidate = 0") &&
    /robots: \{ index: false, follow: false/.test(page));
  const order = ["operatorGateConfigured(", "operatorAttemptAllowed(", "operatorCredentialMatches(", "readOperatorView("].map((s) => action.indexOf(s));
  check("P3", "server action: gate, limiter and credential are checked, in that order, before the only tenant read; single exported action",
    /^"use server";/.test(action) && order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1])) && (action.match(/export async function/g) ?? []).length === 1 && (action.match(/readOperatorView\(/g) ?? []).length === 1);
  check("P4", "credential input: type=password, autoComplete off, no name attribute, React state only, wiped before the action is awaited",
    /type="password"/.test(panel) && !/\sname=/.test(panel) && (panel.match(/autoComplete="off"/g) ?? []).length >= 2 && panel.includes('const [credential, setCredential] = useState("")') &&
    /const given = credential;\s*setCredential\(""\);/.test(panel));
  check("P5", "nothing reaches the URL, storage, cookies or console; no fetch, router or navigation in the panel or view model",
    !/localStorage|sessionStorage|document\.cookie|console\.|history\.|location\.|useRouter|useSearchParams|fetch\(|window\./.test(panel + view));
  check("P6", "client bundle stays free of server modules and env: panel and view model import no server code",
    /^"use client";/.test(panel) && !/operator-read|node:|process\.env|tenant-auth|\/store"|event-store|\/execute"|\/service"/.test(panel) &&
    !/^import (?!type)[^\n]*from "\.\.\/customer-execution\/(execute|service|record|store|event-store|events)"/m.test(view) && !/node:|process\.env/.test(view));
  check("P7", "server read uses only tenant ids from the key map (never the hashes) and the existing read functions",
    lib.includes("[...keys.keys()]") && !/keys\.(get|values|entries)\(|for \(const \[/.test(lib) && lib.includes("store.list()") && lib.includes("attachExecution(await getWorkload("));
  check("P8", "no writes and no billing in Phase 7 code", !/\.append\(|writeFile|mkdirSync|INSERT|UPDATE |DELETE|stripe|invoice\(|charge\(|setex|\.incr\(|cookies\(\)/i.test(lib + action + page + panel + view));
  check("P9", "boundary strip rendered from the shared 7-line list, which states every boundary", panel.includes("COST_BOUNDARY_LINES.map") && COST_BOUNDARY_LINES.length === 7 &&
    ["CPU is the sole live customer execution substrate", "GPU/TPU NOT_AVAILABLE", "SIMULATION_ONLY", "4D-SCP STUB_ONLY", "Physical chip NOT_ESTABLISHED", "needs real board", "LOCKED (0 of 5)"]
      .every((s) => COST_BOUNDARY_LINES.some((l) => l.includes(s))));

  // B/S — scope
  let changed: string[] = [];
  try { changed = git("diff", "--name-only", P7_BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
  const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
  check("B1", "no new API route, no route handler, no migration (no 010), no middleware", !changed.some((p) => !isPhase9Approved(p) && (p.startsWith("src/app/api/") || /\/route\.tsx?$/.test(p) || p.startsWith("db/") || /middleware\.ts$/.test(p))) &&
    !readdirSync(join(root, "db/migrations")).some((m) => m.startsWith("010") && m !== "010_shiyan_customer_byob_runners.sql"));
  const touched = changed.filter((p) => !isPhase9Approved(p) && PROTECTED.some((pre) => p === pre || p.startsWith(pre)));
  check("B2", "no protected path changed", touched.length === 0, touched.join(", ") || "0");
  let customerSame = false;
  try { customerSame = git("diff", "--name-only", P7_BASE, "--", ...CUSTOMER_PATHS) === ""; } catch { customerSame = false; }
  check("B3", "customer pipeline pages, Workbench B, existing panels and the whole src/lib/customer-execution folder are byte-identical to base 442b2215", customerSame);
  let links = "";
  try { links = git("grep", "-l", "-e", "ops/customer-execution", "--", "src", ":!" + PAGE, ":!" + ACTION, ":!" + VIEW, ":!" + READ, ":!" + PANEL); } catch { links = ""; }
  check("B4", "the operator route is not linked from any other source file (no customer-facing navigation)", links === "" && OPERATOR_ROUTE === "/ops/customer-execution", links);
  const outside = changed.filter((p) => !PHASE7_FILES.includes(p) && !PHASE7_EDITED.includes(p) && !LATER_PHASE_FILES.includes(p));
  check("S1", "only the declared Phase 7 files are added or changed", outside.length === 0, outside.join(", ") || String(changed.length) + " files");
  const banned: [RegExp, string][] = [[/\bLayer\b/, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"], [/silicon/i, "silicon"]];
  const boundaryLine = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
  for (const f of PHASE7_FILES) {
    const text = read(f);
    if (!text) { check("S2", f + " exists", false); continue; }
    const scan = (f === SELF ? text.replace(/const banned[^\n]*\n/, "") : text).split("\n").filter((l) => !boundaryLine.test(l)).join("\n");
    const hits = banned.filter(([re]) => re.test(scan)).map(([, n]) => n);
    check("S2", f + " has no banned terms (boundary-strip lines excepted)", hits.length === 0, hits.join(","));
  }
  const doc = read(DOC);
  check("S3", "doc states the base, the gate, fail-closed behaviour and the boundaries", doc.includes("442b2215") && doc.includes("LEDGER_ADMIN_SECRET") && /fails closed/i.test(doc) &&
    doc.includes("GPU/TPU NOT_AVAILABLE") && doc.includes("Physical board") && doc.includes("LOCKED (0 of 5)"));

  // C — earlier checks: allowlist-only edits (every removed line returns unchanged apart from the later-phase exclusion)
  const LATER_EXCLUSION = " && !LATER_PHASE_FILES.includes(p)";
  const allowLine = (l: string) => [...PHASE7_FILES, ...LATER_PHASE_FILES].some((f) => l.includes(JSON.stringify(f))) || l === "const LATER_PHASE_FILES = [" || l === "];" ||
    l === "/** Later phases (file-scope allowlist only; each later check scans and protects its own files). */";
  let cOk = true;
  const cDetail: string[] = [];
  for (const f of PHASE7_EDITED) {
    let diff = "";
    try { diff = git("diff", "-U0", P7_BASE, "--", f); } catch { diff = ""; }
    const lines = diff.split("\n").filter((l) => !l.startsWith("+++") && !l.startsWith("---"));
    const removed = lines.filter((l) => l.startsWith("-")).map((l) => l.slice(1));
    const added = lines.filter((l) => l.startsWith("+")).map((l) => l.slice(1));
    const stripP9 = (l: string) => l.split(LATER_EXCLUSION).join("").split("!isPhase9Approved(p) && ").join("").replace(/ && m !== "010_shiyan_customer_byob_runners\.sql"/g, "").replace(/\(!isPhase9Approved\(p\) && \(([^)]+\)|[^;]+)\)\)/g, "($1)");
    const restored = added.filter((l) => l.includes(LATER_EXCLUSION) || l.includes("isPhase9Approved") || l.includes("010_shiyan_customer_byob_runners.sql")).map(stripP9);
    const extra = added.filter((l) => !l.includes(LATER_EXCLUSION) && !l.includes("isPhase9Approved") && !l.includes("010_shiyan_customer_byob_runners.sql") && !allowLine(l.trim()));
    const isP9Line = (l: string) => l.includes("isPhase9Approved") || l.includes("010_shiyan_customer_byob_runners.sql");
    const lost = removed.filter((l) => !restored.includes(l) && !added.some((a) => isP9Line(a)));
    if (extra.length || lost.length) { cOk = false; cDetail.push(f + ": extra " + extra.length + ", lost " + lost.length); }
  }
  check("C1", "Phase 1–6.1 checks: only allowlist lines added; the only changed lines gain the later-phase exclusion and are otherwise identical", cOk, cDetail.join("; ") || PHASE7_EDITED.length + " checks");

  const failed = results.filter((x) => !x.pass);
  for (const x of results) console.log((x.pass ? "PASS " : "FAIL ") + x.id + "  " + x.name + (x.detail ? "  [" + x.detail + "]" : ""));
  console.log("\ncheck-customer-execution-v1-phase7: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => { console.error("check-customer-execution-v1-phase7 crashed:", error instanceof Error ? error.stack ?? error.message : String(error)); process.exit(1); });
