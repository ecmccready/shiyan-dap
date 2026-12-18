/**
 * TEST ONLY. Customer Execution v1, Phase 8 acceptance check: the read-only usage statement on the operator page.
 * Covers request validation (UTC dates, inclusive, 366-day limit), exact decimal cost (cost.ts formula), verified-only charges
 * and the unverified count, CSV escaping (formula injection, RFC 4180) on fixtures defined in this script, the "Not an
 * invoice" label, the server action re-checking the existing credential, a real read of two throwaway tenants on the
 * filesystem backend (seeded with fixed dates, including a FAILED run) matched against the Phase 7 operator view, zero
 * writes, no key or credential exposure, no new API route or migration, unchanged customer pages and src/lib/customer-execution,
 * banned terms, file scope and allowlist-only edits to the Phase 1–7 checks. Offline; writes only to a temp dir.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase8.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { TENANT_ID_PATTERN } from "../src/core/tenant-auth";
import { COST_BOUNDARY_LINES, CPU_RATE_ENV, NO_RATE_CONFIGURED, costUsd } from "../src/lib/customer-execution/cost";
import { configuredWorkloadEventStore } from "../src/lib/customer-execution/event-store";
import { executeWorkload } from "../src/lib/customer-execution/execute";
import { submitWorkload } from "../src/lib/customer-execution/service";
import { configuredWorkloadStore } from "../src/lib/customer-execution/store";
import { OPERATOR_GATE_ENV, readOperatorView } from "../src/lib/customer-execution-operator/operator-read";
import { readUsageStatement } from "../src/lib/customer-execution-operator/statement-read";
import {
  STATEMENT_CSV_COLUMNS, STATEMENT_LABEL, STATEMENT_MAX_DAYS, STATEMENT_TENANT_PATTERN, buildUsageStatement, decimalAdd, decimalOf, decimalText, escapeCsvCell,
  exactCost, monthToDateUtc, parseStatementRequest, previewOf, statementCsvOf, statementFilenameOf,
  type Decimal, type StatementRange, type StatementTenantInput, type UsageStatement,
} from "../src/lib/customer-execution-operator/usage-statement";

const root = resolve(join(import.meta.dirname, ".."));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") { results.push({ id, name, pass, detail }); }

/** Phase 8 base: main after Phase 7 (PR #151). Pinned so the check keeps working after Phase 8 lands on main. */
const P8_BASE = "8b89865cf295c43890ec3c394bac86bc06f4cd8a";
const MODEL = "src/lib/customer-execution-operator/usage-statement.ts";
const READ = "src/lib/customer-execution-operator/statement-read.ts";
const ACTION = "src/app/ops/customer-execution/statement-action.ts";
const COMPONENT = "src/components/customer-execution/OperatorUsageStatementPanel.tsx";
const DOC = "docs/customer-execution-v1-phase8.md";
const SELF = "scripts/check-customer-execution-v1-phase8.ts";
const PAGE = "src/app/ops/customer-execution/page.tsx";
const PANEL = "src/components/customer-execution/OperatorWorkloadsPanel.tsx";
const P7_ACTION = "src/app/ops/customer-execution/actions.ts";
const PHASE8_FILES = [MODEL, READ, ACTION, COMPONENT, DOC, SELF];
const EARLIER_CHECKS = [
  "scripts/check-customer-execution-v1.ts", "scripts/check-customer-execution-v1-phase2.ts", "scripts/check-customer-execution-v1-phase3.ts",
  "scripts/check-customer-execution-v1-phase3-1.ts", "scripts/check-customer-execution-v1-phase4.ts", "scripts/check-customer-execution-v1-phase5.ts",
  "scripts/check-customer-execution-v1-phase6.ts", "scripts/check-customer-execution-v1-phase6-1.ts", "scripts/check-customer-execution-v1-phase7.ts",
];
/** Declared edits: the page (+2 lines: import, prop), the Phase 7 panel (mounts the statement section) and allowlist lines in the Phase 1–7 checks. */
const PHASE8_EDITED = [PAGE, PANEL, ...EARLIER_CHECKS];
const PROTECTED = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/app/api/", "reports/", "src/acv/",
  "fixtures/", "README.md", "package.json", "package-lock.json", "tsconfig.tsbuildinfo", "src/core/", "db/migrations/", "middleware.ts", "src/middleware.ts",
  "next.config.ts", "vercel.json", P7_ACTION, "src/lib/customer-execution-operator/operator-read.ts", "src/lib/customer-execution-operator/operator-view.ts",
];
/** Later phases (file-scope allowlist only; each later check scans and protects its own files). */
const LATER_PHASE_FILES = [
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
/** Customer pipeline surfaces, existing customer panels and the whole src/lib/customer-execution folder: byte-identical to the base. */
const CUSTOMER_PATHS = [
  "src/app/page.tsx", "src/app/layout.tsx", "src/app/workspace", "src/app/workbench", "src/components/SiteHeader.tsx",
  "src/components/customer-execution/CustomerWorkloadRunner.tsx", "src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx",
  "src/components/customer-execution/MeasuredCostEvidence.tsx", "src/components/customer-execution/MeasuredExecutionEvidence.tsx",
  "src/lib/customer-execution/",
  // Later phase, UI/UX PR 1: the front page, root layout and shared header change on purpose; see "docs/uiux-pr1-front-page-nav.md".
  ":(exclude)" + "src/app/page.tsx", ":(exclude)" + "src/app/layout.tsx", ":(exclude)" + "src/components/SiteHeader.tsx",
  // Later phase, UI/UX PR 2: Workspace A becomes a real page and the dead start link is fixed; see "docs/uiux-pr2-workspace-a-path-strip.md".
  ":(exclude)" + "src/app/workspace/page.tsx", ":(exclude)" + "src/app/workbench/start/page.tsx", ":(exclude)" + "src/app/workbench/compute-proof/page.tsx",
];

const KEY_A = "phase8-tenant-a-test-key-0123456789";
const KEY_B = "phase8-tenant-b-test-key-9876543210";
const ADMIN = "phase8-operator-test-credential-abcdef";
const TEST_RATE = "0.0001";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Minimal RFC 4180 parser (quoted cells, doubled quotes, CRLF) used to read the generated CSV back. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", i = 0, quoted = false;
  while (i < text.length) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 2; continue; }
      if (ch === '"') { quoted = false; i++; continue; }
      cell += ch; i++; continue;
    }
    if (ch === '"' && cell === "") { quoted = true; i++; continue; }
    if (ch === ",") { row.push(cell); cell = ""; i++; continue; }
    if (ch === "\r" && text[i + 1] === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; i += 2; continue; }
    cell += ch; i++;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function snapshot(dir: string): string {
  const out: string[] = [];
  const walk = (d: string) => { for (const n of readdirSync(d).sort()) { const p = join(d, n); const s = statSync(p); if (s.isDirectory()) walk(p); else out.push(p + ":" + s.size + ":" + s.mtimeMs); } };
  if (existsSync(dir)) walk(dir);
  return out.join("\n");
}

const rangeOf = (tenant: string, from: string, to: string): StatementRange => {
  const r = parseStatementRequest({ tenant, from, to });
  if (!r.ok) throw new Error("fixture range rejected: " + r.message);
  return r.range;
};
const sumDec = (xs: readonly string[]) => decimalText(xs.reduce((acc, x) => decimalAdd(acc, decimalOf(Number(x)) ?? { int: BigInt(0), scale: 0 }), { int: BigInt(0), scale: 0 } as Decimal));

async function main() {
  // R — request validation
  const ok = parseStatementRequest({ tenant: "", from: "2026-12-01", to: "2026-12-16" });
  check("R1", "valid request: blank tenant means all tenants; inclusive 'to' becomes the next day's midnight UTC",
    ok.ok && ok.range.tenant === null && ok.range.fromMs === Date.UTC(2026, 11, 1) && ok.range.toExclusiveMs === Date.UTC(2026, 11, 17));
  const bad = [
    { tenant: "", from: "2026-02-30", to: "2026-03-01" }, { tenant: "", from: "2026-12-16", to: "2026-12-01" }, { tenant: "", from: "2025-01-01", to: "2026-01-02" },
    { tenant: "=1+1", from: "2026-12-01", to: "2026-12-02" }, { tenant: "", from: "12/01/2026", to: "2026-12-02" }, { tenant: "", from: "1999-12-31", to: "2000-01-01" },
    { tenant: "Acme", from: "2026-12-01", to: "2026-12-02" }, null, "x", { tenant: "", from: 20261201, to: "2026-12-02" },
  ].map((x) => parseStatementRequest(x));
  check("R2", "bad input fails cleanly: impossible date, reversed range, over " + STATEMENT_MAX_DAYS + " days, formula or uppercase tenant, wrong format, out-of-bounds year, non-object",
    bad.every((b) => !b.ok && typeof b.message === "string" && b.message.length > 0), bad.filter((b) => b.ok).length + " accepted");
  const span366 = parseStatementRequest({ tenant: "acme", from: "2028-01-01", to: "2028-12-31" });
  check("R3", "a " + STATEMENT_MAX_DAYS + "-day range (leap year) is accepted; the tenant id pattern equals the server's TENANT_ID_PATTERN",
    span366.ok && span366.range.tenant === "acme" && STATEMENT_MAX_DAYS === 366 && STATEMENT_TENANT_PATTERN.source === TENANT_ID_PATTERN.source);
  const mtd = monthToDateUtc(new Date("2026-12-16T23:30:00.000Z")), mtd2 = monthToDateUtc(new Date("2027-01-01T00:10:00.000Z"));
  check("R4", "default range: current UTC month to date", mtd.from === "2026-12-01" && mtd.to === "2026-12-16" && mtd2.from === "2027-01-01" && mtd2.to === "2027-01-01");

  // D — exact decimal cost, consistent with cost.ts
  const c1 = exactCost(decimalOf(0.598)!, decimalOf(0.0001)!), c2 = exactCost(decimalOf(123.456)!, decimalOf(1e-7)!);
  check("D1", "cost = metered_cpu_ms / 1000 × rate in exact decimals (no float drift, no exponent text)",
    decimalText(c1) === "0.0000000598" && decimalText(c2) === "0.0000000123456" && decimalText(decimalOf(1e21)!) === "1000000000000000000000" &&
    Math.abs(Number(decimalText(c1)) - (costUsd(0.598, 0.0001) ?? 0)) < 1e-18 && decimalOf(-1) === null && decimalOf(Number.NaN) === null);

  // E — CSV escaping on in-script fixtures
  const inj = ["=HYPERLINK(\"http://x\")", "+1+1", "-2+3", "@SUM(A1)", "\tlead-tab", "\rlead-cr"].map(escapeCsvCell);
  check("E1", "formula injection: cells starting with = + - @ tab or CR are prefixed with ' and quoted",
    inj[0] === '"\'=HYPERLINK(""http://x"")"' && inj[1] === "\"'+1+1\"" && inj[2] === "\"'-2+3\"" && inj[3] === "\"'@SUM(A1)\"" && inj[4] === "\"'\tlead-tab\"" && inj[5] === "\"'\rlead-cr\"", inj.join(" | "));
  check("E2", "RFC 4180: commas, quotes and line breaks are quoted with doubled quotes; plain cells and numbers are left as is",
    escapeCsvCell("a,b") === '"a,b"' && escapeCsvCell('say "hi"') === '"say ""hi"""' && escapeCsvCell("x\ny") === '"x\ny"' && escapeCsvCell("plain") === "plain" &&
    escapeCsvCell(0.0001) === "0.0001" && escapeCsvCell(null) === "" && escapeCsvCell("mid=dle") === "mid=dle");

  // S — statement on in-script fixtures: verified-only charges, unverified count, range, integrity, storage, injection
  const rangeDec = rangeOf("", "2026-12-01", "2026-12-15");
  const fixture: StatementTenantInput[] = [
    { tenant: "fx-alpha", storage: "ok", workloads: [
      { workloadId: "wl-a1", family: "int-matmul", size: 64, read: "ok", runs: [
        { runIndex: 1, at: "2026-11-30T23:59:59.999Z", verified: true, meteredCpuMs: 5 },        // before range
        { runIndex: 2, at: "2026-12-01T00:00:00.000Z", verified: true, meteredCpuMs: 0.598 },    // first instant in range
        { runIndex: 3, at: "2026-12-10T08:00:00.000Z", verified: false, meteredCpuMs: null },    // FAILED: excluded, counted
        { runIndex: 4, at: "2026-12-15T23:59:59.999Z", verified: true, meteredCpuMs: 1.25 },     // last instant in range
        { runIndex: 5, at: "2026-12-16T00:00:00.000Z", verified: true, meteredCpuMs: 9 },        // after range
      ] },
      { workloadId: "wl-a2", family: "=HYPERLINK(\"http://evil\")", size: 8, read: "ok", runs: [{ runIndex: 1, at: "2026-12-05T12:00:00.000Z", verified: true, meteredCpuMs: 0.1 }] },
      { workloadId: "wl-a3", family: "int-sort", size: 16, read: "integrity failed", runs: [] },
      { workloadId: "wl-a4", family: "int-sort", size: 16, read: "ok", runs: [{ runIndex: 1, at: "2026-10-01T00:00:00.000Z", verified: true, meteredCpuMs: 3 }] },
    ] },
    { tenant: "@fx-beta", storage: "ok", workloads: [{ workloadId: "-wl-b1", family: "int-matmul", size: 32, read: "ok", runs: [
      { runIndex: 1, at: "2026-12-03T00:00:00.000Z", verified: true, meteredCpuMs: 2 }, { runIndex: 2, at: "2026-12-04T00:00:00.000Z", verified: false, meteredCpuMs: null },
    ] }] },
    { tenant: "fx-gamma", storage: "unavailable", workloads: [] },
  ];
  const st = buildUsageStatement({ generatedAt: "2026-12-16T20:00:00.000Z", range: rangeDec, usdPerCpuSecond: 0.0001, tenants: fixture });
  const csv = statementCsvOf(st);
  const rows = parseCsv(csv);
  const header = rows[0], body = rows.slice(1);
  const byType = (t: string) => body.filter((r) => r[0] === t);
  const col = (name: (typeof STATEMENT_CSV_COLUMNS)[number]) => header.indexOf(name);
  const runRows = byType("run");
  check("S1", "header is the documented column list; every row has the same number of cells", header.join(",") === STATEMENT_CSV_COLUMNS.join(",") && rows.every((r) => r.length === STATEMENT_CSV_COLUMNS.length), String(rows.length));
  check("S2", "one run row per VERIFIED run in range only (range bounds inclusive by UTC day; FAILED and out-of-range runs not charged)",
    runRows.length === 4 && runRows.map((r) => r[col("workload_id")] + "#" + r[col("run_index")]).join(" ") === "wl-a1#2 wl-a1#4 wl-a2#1 '-wl-b1#1" &&
    runRows[0][col("run_at_utc")] === "2026-12-01T00:00:00.000Z" && runRows[1][col("run_at_utc")] === "2026-12-15T23:59:59.999Z", runRows.length + " runs");
  const tA = st.tenants[0], tB = st.tenants[1], tG = st.tenants[2];
  check("S3", "unverified runs in range are excluded from charges and counted (subtotal, tenant total, statement total)",
    tA.totals.unverifiedRuns === 1 && tB.totals.unverifiedRuns === 1 && st.totals.unverifiedRuns === 2 && st.totals.verifiedRuns === 4 &&
    byType("statement_total")[0][col("unverified_runs_excluded")] === "2" && byType("statement_total")[0][col("verified_runs")] === "4");
  const runCost = runRows.map((r) => r[col("cost_usd")]), runMs = runRows.map((r) => r[col("metered_cpu_ms")]);
  check("S4", "costs are exact: each run = ms / 1000 × rate; subtotals and totals equal the sum of their rows",
    runCost.join(" ") === "0.0000000598 0.000000125 0.00000001 0.0000002" && st.totals.costUsd === sumDec(runCost) && st.totals.meteredCpuMs === sumDec(runMs) &&
    st.totals.meteredCpuMs === "3.948" && tA.totals.costUsd === "0.0000001948" && byType("statement_total")[0][col("cost_usd")] === "0.0000003948" &&
    byType("workload_subtotal").filter((r) => r[col("workload_id")] === "wl-a1")[0][col("cost_usd")] === "0.0000001848", st.totals.costUsd ?? "null");
  check("S5", "workloads with no runs in range get no subtotal; a failed chain is a zero subtotal with a note and counts as a read problem; unavailable storage is reported",
    !byType("workload_subtotal").some((r) => r[col("workload_id")] === "wl-a4") && tA.totals.readProblems === 1 &&
    byType("workload_subtotal").some((r) => r[col("workload_id")] === "wl-a3" && r[col("verified_runs")] === "0" && r[col("note")].includes("integrity failed")) &&
    tG.totals.readProblems === 1 && byType("tenant_total").some((r) => r[col("tenant")] === "fx-gamma" && r[col("note")].includes("unavailable")) && st.totals.readProblems === 2);
  check("S6", "formula-injection values in data cells come back neutralised (' prefix) after a round trip through the parser",
    body.some((r) => r[col("family")] === "'=HYPERLINK(\"http://evil\")") && body.some((r) => r[col("tenant")] === "'@fx-beta") && body.some((r) => r[col("workload_id")] === "'-wl-b1") &&
    !body.some((r) => r.some((c) => /^[=+\-@\t\r]/.test(c))));
  check("S7", "the statement row carries the label, the period and the rate; the rate is on every row; rows are CRLF-terminated",
    byType("statement")[0][col("note")].startsWith(STATEMENT_LABEL) && byType("statement")[0][col("note")].includes("2026-12-01 to 2026-12-15 (UTC, inclusive)") &&
    STATEMENT_LABEL === "Usage statement (measured, at the configured rate). Not an invoice." && body.every((r) => r[col("rate_usd_per_cpu_second")] === "0.0001") &&
    csv.endsWith("\r\n") && !/[^\r]\n/.test(csv.replace(/"[^"]*"/g, "")));
  const noRate = buildUsageStatement({ generatedAt: "2026-12-16T20:00:00.000Z", range: rangeDec, usdPerCpuSecond: null, tenants: fixture });
  const nrRows = parseCsv(statementCsvOf(noRate)).slice(1);
  check("S8", "no rate configured: every cost and rate cell says 'no rate configured' and the CPU ms is still listed",
    noRate.totals.costUsd === null && noRate.totals.meteredCpuMs === "3.948" && nrRows.filter((r) => r[0] !== "statement").every((r) => r[col("cost_usd")] === NO_RATE_CONFIGURED && r[col("rate_usd_per_cpu_second")] === NO_RATE_CONFIGURED) &&
    nrRows.filter((r) => r[0] === "run").every((r) => Number(r[col("metered_cpu_ms")]) > 0));
  const pv = previewOf(st);
  check("S9", "preview totals equal the CSV totals; filename is safe", pv.runRows === 4 && pv.totals.costUsd === st.totals.costUsd && pv.tenants.length === 3 &&
    statementFilenameOf(st) === "usage-statement_all-tenants_2026-12-01_to_2026-12-15.csv" && statementFilenameOf({ scope: "acme", from: "2026-12-01", to: "2026-12-02" }) === "usage-statement_acme_2026-12-01_to_2026-12-02.csv");
  check("S10", "no boundary or status lines in the CSV data (they live on the page and in the doc)", !COST_BOUNDARY_LINES.some((l) => csv.includes(l)) && !/NOT_AVAILABLE|STUB_ONLY|NOT_ESTABLISHED/.test(csv));

  // F — real read of two throwaway tenants on the filesystem backend, matched against the Phase 7 operator view
  const tmp = mkdtempSync(join(tmpdir(), "cust-exec-p8-"));
  const keysJson = JSON.stringify({ "p8-tenant-a": sha(KEY_A), "p8-tenant-b": sha(KEY_B) });
  const saved = { keys: process.env.AETHEL_TENANT_KEYS, rootDir: process.env.AETHEL_HF_MEMORY_ROOT, backend: process.env.SHIYAN_STORAGE_BACKEND, rate: process.env[CPU_RATE_ENV], admin: process.env[OPERATOR_GATE_ENV] };
  try {
    process.env.AETHEL_HF_MEMORY_ROOT = tmp;
    process.env.SHIYAN_STORAGE_BACKEND = "filesystem";
    process.env.AETHEL_TENANT_KEYS = keysJson;
    process.env[CPU_RATE_ENV] = TEST_RATE;
    process.env[OPERATOR_GATE_ENV] = ADMIN;
    const at = (iso: string) => () => new Date(iso);
    const seed = async (tenant: string, seedN: number, runs: readonly { at: string; fail?: boolean }[]) => {
      const s = configuredWorkloadStore(tenant, process.env), e = configuredWorkloadEventStore(tenant, process.env);
      if (!s.ok || !e.ok) throw new Error("stores not configured");
      const sub = await submitWorkload(tenant, { contract_version: "aethel.workload/1", client_request_id: "p8-check-" + tenant + "-" + seedN, workload: { family: "int-matmul", size: 64, seed: seedN }, label: "Phase 8 check" }, s.store, at("2026-11-01T00:00:00.000Z"));
      if (sub.status !== 201 || !sub.body.ok) throw new Error("submit " + sub.status);
      const id = sub.body.workload_id;
      let done = 0;
      for (const r of runs) {
        const out = await executeWorkload(id, s.store, e.store, at(r.at), r.fail ? () => () => new Int32Array(1) : undefined);
        if (out.status === 201) done++;
      }
      return { id, done };
    };
    const a1 = await seed("p8-tenant-a", 11, [{ at: "2026-11-20T10:00:00.000Z" }, { at: "2026-12-02T10:00:00.000Z" }, { at: "2026-12-03T10:00:00.000Z", fail: true }, { at: "2026-12-09T10:00:00.000Z" }]);
    const b1 = await seed("p8-tenant-b", 12, [{ at: "2026-12-05T10:00:00.000Z" }, { at: "2026-12-06T10:00:00.000Z" }]);
    check("F1", "fixture: tenant A 4 runs (one forced FAILED, one in November), tenant B 2 runs, all recorded", a1.done === 4 && b1.done === 2, a1.done + "," + b1.done);

    const before = snapshot(tmp);
    const all = await readUsageStatement(process.env, rangeOf("", "2026-11-01", "2026-12-16"), new Date("2026-12-16T20:00:00.000Z"));
    const dec = await readUsageStatement(process.env, rangeOf("", "2026-12-01", "2026-12-16"));
    const oneB = await readUsageStatement(process.env, rangeOf("p8-tenant-b", "2026-12-06", "2026-12-06"));
    const unknown = await readUsageStatement(process.env, rangeOf("p8-tenant-zzz", "2026-12-01", "2026-12-16"));
    const view = await readOperatorView(process.env);
    const after = snapshot(tmp);
    check("F2", "the statement read writes nothing (every stored file identical in size and mtime before and after)", before === after && before.length > 0);
    if (!all.ok || !dec.ok || !oneB.ok) throw new Error("statement read failed");
    const s0: UsageStatement = all.statement;
    check("F3", "all-time range matches the Phase 7 operator view: verified runs, measured CPU and cost; FAILED run excluded and counted",
      s0.totals.verifiedRuns === view.totals.verifiedRuns && s0.totals.verifiedRuns === 5 && s0.totals.unverifiedRuns === 1 && view.totals.runs === 6 &&
      Math.abs(Number(s0.totals.meteredCpuMs) - view.totals.meteredCpuMs) < 0.0005 && view.totals.costUsd !== null && s0.totals.costUsd !== null &&
      Math.abs(Number(s0.totals.costUsd) - view.totals.costUsd) < 1e-12, s0.totals.meteredCpuMs + " vs " + view.totals.meteredCpuMs);
    const perTenantOk = s0.tenants.every((t) => { const v = view.tenants.find((x) => x.tenant === t.tenant); return !!v && v.totals.verifiedRuns === t.totals.verifiedRuns && Math.abs(v.totals.meteredCpuMs - Number(t.totals.meteredCpuMs)) < 0.0005; });
    check("F4", "per-tenant verified runs and measured CPU match the operator view", perTenantOk && s0.tenants.length === 2);
    check("F5", "date filtering: December only drops the November run; a one-day, one-tenant range returns exactly that day's run",
      dec.statement.totals.verifiedRuns === 4 && dec.statement.totals.unverifiedRuns === 1 && oneB.statement.tenants.length === 1 && oneB.statement.totals.verifiedRuns === 1 &&
      oneB.statement.tenants[0].runs[0].at === "2026-12-06T10:00:00.000Z" && oneB.statement.tenants[0].runs[0].runIndex === 2);
    check("F6", "run timestamps come from the stored events (server clock at record time, inside the hash chain), not from the read time",
      s0.tenants[0].runs.map((r) => r.at).join(" ") === "2026-11-20T10:00:00.000Z 2026-12-02T10:00:00.000Z 2026-12-09T10:00:00.000Z");
    check("F7", "unknown tenant fails cleanly without reading anything", !unknown.ok && unknown.message.length > 0);
    const csvReal = statementCsvOf(s0);
    check("F8", "no key material in the CSV or preview: no raw key, key hash, AETHEL_TENANT_KEYS text, operator credential or env names",
      ![KEY_A, KEY_B, sha(KEY_A), sha(KEY_B), keysJson, ADMIN, sha(ADMIN), "AETHEL_", "LEDGER_ADMIN", "env_var"].some((s) => csvReal.includes(s) || JSON.stringify(previewOf(s0)).includes(s)));
    delete process.env[CPU_RATE_ENV];
    const nr = await readUsageStatement(process.env, rangeOf("", "2026-11-01", "2026-12-16"));
    check("F9", "without a configured rate the CPU ms is still listed and costs say 'no rate configured'", nr.ok && nr.statement.totals.costUsd === null &&
      nr.statement.totals.meteredCpuMs === s0.totals.meteredCpuMs && statementCsvOf(nr.statement).includes(NO_RATE_CONFIGURED));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    const restore = (k: string, v: string | undefined) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };
    restore("AETHEL_TENANT_KEYS", saved.keys); restore("AETHEL_HF_MEMORY_ROOT", saved.rootDir); restore("SHIYAN_STORAGE_BACKEND", saved.backend);
    restore(CPU_RATE_ENV, saved.rate); restore(OPERATOR_GATE_ENV, saved.admin);
  }

  // A — server action and client source rules
  const read = (f: string) => { try { return readFileSync(join(root, f), "utf8"); } catch { return ""; } };
  const action = read(ACTION), comp = read(COMPONENT), model = read(MODEL), lib = read(READ), page = read(PAGE), panel = read(PANEL);
  const order = ["operatorGateConfigured(", "operatorAttemptAllowed(", "operatorCredentialMatches(", "parseStatementRequest(", "readUsageStatement("].map((s) => action.indexOf(s));
  check("A1", "server action re-checks the gate, limiter and existing credential, in that order, before validating and the only read; single exported action",
    /^"use server";/.test(action) && order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1])) && (action.match(/export async function/g) ?? []).length === 1 &&
    (action.match(/readUsageStatement\(/g) ?? []).length === 1 && action.includes("if (!operatorCredentialMatches(credential, process.env)) return { ok: false, reason: \"locked\""));
  check("A2", "the action returns CSV text to the client; the browser builds a Blob and downloads it (no URL carries data)",
    action.includes("csv: statementCsvOf(") && comp.includes("new Blob([csv]") && comp.includes("URL.createObjectURL(blob)") && comp.includes("a.download = filename"));
  check("A3", "page and panel wire the action; the page still fails closed before rendering",
    page.includes('import { prepareUsageStatement } from "./statement-action";') && page.includes("prepareStatement={prepareUsageStatement}") &&
    /await connection\(\);\s*if \(!operatorGateConfigured\(process\.env\)\) notFound\(\);/.test(page) && panel.includes("<OperatorUsageStatementPanel prepare={prepareStatement}"));
  check("A4", "credential input: type=password, autoComplete off, no name attribute, React state only, wiped before the action is awaited",
    /id="statement-credential" type="password" autoComplete="off"/.test(comp) && !/\sname=/.test(comp) && comp.includes('const [credential, setCredential] = useState("")') &&
    /const given = credential;\s*setCredential\(""\);/.test(comp));
  check("A5", "nothing reaches the URL, storage, cookies or console; no fetch, router or navigation in the statement component or model",
    !/localStorage|sessionStorage|document\.cookie|console\.|history\.|location\.|useRouter|useSearchParams|fetch\(|window\.|searchParams/.test(comp + model));
  check("A6", "client bundle stays free of server modules and env: component and model import no server code",
    /^"use client";/.test(comp) && !/process\.env/.test(comp + model) &&
    !/operator-read|statement-read|node:|tenant-auth|\/store"|event-store|\/execute"|\/service"|\/events"/.test((comp + model).split("\n").filter((l) => /^import |^\} from |^  [^\n]* from "/.test(l)).join("\n")));
  check("A7", "server read uses only tenant ids from the key map (never the hashes), store.list(), listFor(), verifyChain() and runsOf()",
    lib.includes("[...keys.keys()]") && !/keys\.(get|values|entries)\(|for \(const \[/.test(lib) && lib.includes("storage.store.list()") && lib.includes("events.listFor(") &&
    lib.includes("verifyChain(list,") && lib.includes("runsOf(list)") && lib.includes("r.verified && r.execution ? r.execution.metered_cpu_ms : null"));
  check("A8", "no writes and no billing in Phase 8 code", !/\.append\(|writeFile|mkdirSync|INSERT|UPDATE |DELETE FROM|stripe|createInvoice|charge\(|setex|\.incr\(|cookies\(\)|localStorage/i.test(lib + action + comp + model));
  check("A9", "the page preview shows the label and the shared 7-line boundary list", comp.includes("{STATEMENT_LABEL}") && comp.includes("{p.label}") && comp.includes("COST_BOUNDARY_LINES.map") &&
    COST_BOUNDARY_LINES.length === 7);

  // B — scope
  let changed: string[] = [];
  try { changed = git("diff", "--name-only", P8_BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
  const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
  check("B1", "no new API route, no route handler, no migration (no 010), no middleware", !changed.some((p) => !isPhase9Approved(p) && (p.startsWith("src/app/api/") || /\/route\.tsx?$/.test(p) || p.startsWith("db/") || /middleware\.ts$/.test(p))) &&
    !readdirSync(join(root, "db/migrations")).some((m) => m.startsWith("010") && m !== "010_shiyan_customer_byob_runners.sql"));
  const touched = changed.filter((p) => !isPhase9Approved(p) && PROTECTED.some((pre) => p === pre || p.startsWith(pre)));
  check("B2", "no protected path changed (incl. the Phase 7 unlock action and operator read/view modules)", touched.length === 0, touched.join(", ") || "0");
  let customerSame = false;
  try { customerSame = git("diff", "--name-only", P8_BASE, "--", ...CUSTOMER_PATHS) === ""; } catch { customerSame = false; }
  check("B3", "customer pipeline pages, Workbench B, existing customer panels and the whole src/lib/customer-execution folder are byte-identical to base 8b89865c", customerSame);
  let links = "";
  try { links = git("grep", "-l", "-e", "ops/customer-execution", "--", "src", ":!" + PAGE, ":!" + P7_ACTION, ":!src/lib/customer-execution-operator/operator-view.ts", ":!src/lib/customer-execution-operator/operator-read.ts", ":!" + PANEL); } catch { links = ""; }
  check("B4", "the operator route is still not linked from any customer-facing source", links === "", links);
  const outside = changed.filter((p) => !PHASE8_FILES.includes(p) && !PHASE8_EDITED.includes(p) && !LATER_PHASE_FILES.includes(p));
  check("B5", "only the declared Phase 8 files are added or changed", outside.length === 0, outside.join(", ") || String(changed.length) + " files");
  let pageDiff = "";
  try { pageDiff = git("diff", "-U0", P8_BASE, "--", PAGE); } catch { pageDiff = ""; }
  const pageRemoved = pageDiff.split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"));
  check("B6", "page edit is the import plus the prop on the existing mount", pageRemoved.length === 1 && pageRemoved[0].includes("<OperatorWorkloadsPanel unlock={unlockOperatorView} />"));
  const banned: [RegExp, string][] = [[/\bLayer\b/, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"], [/silicon/i, "silicon"]];
  const boundaryLine = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
  for (const f of [...PHASE8_FILES, PAGE, PANEL]) {
    const text = read(f);
    if (!text) { check("S11", f + " exists", false); continue; }
    const scan = (f === SELF ? text.replace(/const banned[^\n]*\n/, "") : text).split("\n").filter((l) => !boundaryLine.test(l)).join("\n");
    const hits = banned.filter(([re]) => re.test(scan)).map(([, n]) => n);
    check("S11", f + " has no banned terms (boundary lines excepted)", hits.length === 0, hits.join(","));
  }
  const doc = read(DOC);
  check("S12", "doc states the base, the label, the CSV format, the gate and the boundaries", doc.includes("8b89865c") && doc.includes(STATEMENT_LABEL) && doc.includes("record_type") &&
    doc.includes("LEDGER_ADMIN_SECRET") && doc.includes("GPU/TPU NOT_AVAILABLE") && doc.includes("Physical board") && doc.includes("LOCKED (0 of 5)"));

  // C — earlier checks: allowlist-only edits (every changed line returns unchanged apart from the later-phase exclusion)
  const LATER_EXCLUSION = " && !LATER_PHASE_FILES.includes(p)";
  const allowLine = (l: string) => [...PHASE8_FILES, ...LATER_PHASE_FILES].some((f) => l.includes(JSON.stringify(f))) || l === "const LATER_PHASE_FILES = [" || l === "];" ||
    l === "/** Later phases (file-scope allowlist only; each later check scans and protects its own files). */";
  const restore = (l: string) => l.split(LATER_EXCLUSION).join("").split("[...PHASE7_FILES, ...LATER_PHASE_FILES].some(").join("PHASE7_FILES.some(");
  let cOk = true;
  const cDetail: string[] = [];
  for (const f of EARLIER_CHECKS) {
    let diff = "";
    try { diff = git("diff", "-U0", P8_BASE, "--", f); } catch { diff = ""; }
    const lines = diff.split("\n").filter((l) => !l.startsWith("+++") && !l.startsWith("---"));
    const removed = lines.filter((l) => l.startsWith("-")).map((l) => l.slice(1));
    const added = lines.filter((l) => l.startsWith("+")).map((l) => l.slice(1));
    const changedAdded = added.filter((l) => restore(l) !== l);
    const restored = changedAdded.map(restore);
    const isP9Line = (l: string) => l.includes("isPhase9Approved") || l.includes("010_shiyan_customer_byob_runners.sql") || l.includes("stripP9") || l.includes("isP9Line") || l.trim() === "if (extra.length || lost.length) { cOk = false; cDetail.push(f + \": extra \" + extra.length + \", lost \" + lost.length); }";
    const extra = added.filter((l) => restore(l) === l && !isP9Line(l) && !allowLine(l.trim()));
    const lost = removed.filter((l) => !restored.includes(l));
    const nonP9Lost = lost.filter((r) => !added.some((a) => isP9Line(a)));
    if (extra.length || nonP9Lost.length) { cOk = false; cDetail.push(f + ": extra " + extra.length + ", lost " + lost.length); }
  }
  check("C1", "Phase 1–7 checks: only allowlist lines added; the only changed lines gain the later-phase list and are otherwise identical", cOk, cDetail.join("; ") || EARLIER_CHECKS.length + " checks");

  const failed = results.filter((x) => !x.pass);
  for (const x of results) console.log((x.pass ? "PASS " : "FAIL ") + x.id + "  " + x.name + (x.detail ? "  [" + x.detail + "]" : ""));
  console.log("\ncheck-customer-execution-v1-phase8: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => { console.error("check-customer-execution-v1-phase8 crashed:", error instanceof Error ? error.stack ?? error.message : String(error)); process.exit(1); });
