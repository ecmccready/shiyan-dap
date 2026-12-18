/**
 * TEST ONLY. Customer Execution v1, Phase 6.1 acceptance check: the "Run your workload" panel on Workbench B keeps the
 * workload id in the address bar (?workload=<id>, via history.replaceState) so a reload keeps it, and shows a visible hint
 * next to Run while Run is disabled because the id is not valid. Covers the pure helpers (urlWithWorkloadId, runHintOf), a
 * fresh submit/run flow through the existing route handlers (filesystem backend, throwaway test tenant) whose returned ids
 * feed the URL helper, the panel's key-handling and URL-write rules, the Clear and data-run-count behaviour, byte-identical
 * page.tsx, zero server-side edits, banned terms and file scope. Offline: no network. Writes only to a temporary directory.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase6-1.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { SIZE_LIMITS } from "../src/lib/aethel-v1/decision-engine";
import { FAMILY_IDS } from "../src/lib/aethel-v1/workloads";
import { SORT_DISTRIBUTIONS, WORKLOAD_LIMITS } from "../src/lib/customer-execution/contract";
import { CPU_RATE_ENV } from "../src/lib/customer-execution/cost";
import { WORKLOAD_ID_INPUT_PATTERN } from "../src/lib/customer-execution/evidence-view";
import {
  RUN_ID_HINT_ID, RUN_KEY_HINT_ID, RUN_NEEDS_ID_HINT, RUN_NEEDS_KEY_HINT, WORKLOAD_QUERY_PARAM, buildSubmission, defaultClientRequestId,
  executeRequest, runHintOf, runSummaryOf, submitOptionsOf, submitOutcomeOf, submitRequest, urlWithWorkloadId,
} from "../src/lib/customer-execution/runner-view";

const root = resolve(join(import.meta.dirname, ".."));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") { results.push({ id, name, pass, detail }); }

/** Phase 6.1 base: main after Phase 6 (PR #149). Pinned so the check keeps working after Phase 6.1 lands on main. */
const P61_BASE = "852a2f2bc208a1938fd62f0c98bc22235f497456";
const VIEW = "src/lib/customer-execution/runner-view.ts";
const PANEL = "src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx";
const PAGE = "src/app/workbench/page.tsx";
const DOC = "docs/customer-execution-v1-phase6-1.md";
const SELF = "scripts/check-customer-execution-v1-phase6-1.ts";
const P6_CHECK = "scripts/check-customer-execution-v1-phase6.ts";
const PHASE61_FILES = [DOC, SELF];
/** Declared edits: the panel, the runner view model, the Phase 6 check (P4 narrowed to allow the id-only replaceState, file scope) and allowlist lines in the Phase 1–5 checks. */
const PHASE61_EDITED = [
  VIEW, PANEL, P6_CHECK, "scripts/check-customer-execution-v1.ts", "scripts/check-customer-execution-v1-phase2.ts", "scripts/check-customer-execution-v1-phase3.ts",
  "scripts/check-customer-execution-v1-phase3-1.ts", "scripts/check-customer-execution-v1-phase4.ts", "scripts/check-customer-execution-v1-phase5.ts",
];
/** Later phases (file-scope allowlist only; each later check scans and protects its own files). */
const LATER_PHASE_FILES = [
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
  "src/components/customer-execution/CustomerWorkloadRunner.tsx",
  "src/app/workbench/", "src/components/aethel-v1/",
];
/** TEST ONLY throwaway tenant key and TEST rate; neither is a real credential or price. */
const KEY = "phase61-test-only-key-0123456789";
const TEST_RATE = "0.00004";
const ID_A = "wl-" + "a1b2c3d4".repeat(4);
const ID_B = "wl-" + "0f9e8d7c".repeat(4);

async function main() {
  // U — pure helpers
  const base = "https://example.test/workbench";
  check("U1", "valid id is written as ?workload=<id> on a bare /workbench URL", urlWithWorkloadId(base, ID_A) === "/workbench?workload=" + ID_A, urlWithWorkloadId(base, ID_A));
  const kept = urlWithWorkloadId(base + "?tab=runs&workload=" + ID_A + "&x=1#stream", " " + ID_B + " ");
  check("U2", "other query parameters and the hash are kept; an existing workload value is replaced", kept === "/workbench?tab=runs&workload=" + ID_B + "&x=1#stream", kept);
  const removedEmpty = urlWithWorkloadId(base + "?tab=runs&workload=" + ID_A + "#stream", "");
  const removedBad = urlWithWorkloadId(base + "?workload=" + ID_A + "&tab=runs", "wl-123");
  check("U3", "an empty or invalid id removes workload and keeps the other parameters and the hash", removedEmpty === "/workbench?tab=runs#stream" && removedBad === "/workbench?tab=runs", removedEmpty + " | " + removedBad);
  const badIds = ["WL-" + "a".repeat(32), "wl-" + "A".repeat(32), "wl-" + "a".repeat(31), "wl-" + "a".repeat(33), "wl-" + "g".repeat(32), KEY, "wl-" + "a".repeat(32) + "&key=" + KEY];
  check("U4", "only ids matching /^wl-[0-9a-f]{32}$/ are ever written; nothing else (including a key) reaches the URL",
    badIds.every((b) => !urlWithWorkloadId(base + "?workload=" + ID_A, b).includes("workload")) && badIds.every((b) => !WORKLOAD_ID_INPUT_PATTERN.test(b.trim())) && WORKLOAD_QUERY_PARAM === "workload");
  const dup = urlWithWorkloadId(base + "?workload=junk&workload=" + KEY, ID_A);
  check("U5", "duplicate or junk workload parameters are collapsed to the single valid id", dup === "/workbench?workload=" + ID_A, dup);
  const idem = urlWithWorkloadId("https://example.test" + urlWithWorkloadId(base + "?a=1#h", ID_A), ID_A);
  check("U6", "idempotent: applying it twice gives the same URL (no loop, no growth)", idem === urlWithWorkloadId(base + "?a=1#h", ID_A), idem);
  const h1 = runHintOf(false, false), h2 = runHintOf(false, true), h3 = runHintOf(true, false), h4 = runHintOf(true, true);
  check("U7", "hint: invalid id gives the id hint with the suggested wording; valid id and empty key gives the soft key hint; otherwise none",
    h1?.kind === "needs-id" && h2?.kind === "needs-id" && h1.text === "Enter or submit a workload id (wl- followed by 32 hex characters) to run." && h1.id === RUN_ID_HINT_ID &&
    h3?.kind === "needs-key" && h3.text === RUN_NEEDS_KEY_HINT && h3.id === RUN_KEY_HINT_ID && h4 === null && RUN_NEEDS_ID_HINT === h1.text);

  // F — fresh flow through the existing route handlers; the ids the server returns feed the URL helper
  const tmp = mkdtempSync(join(tmpdir(), "cust-exec-p61-"));
  const saved = { keys: process.env.AETHEL_TENANT_KEYS, rootDir: process.env.AETHEL_HF_MEMORY_ROOT, backend: process.env.SHIYAN_STORAGE_BACKEND, rate: process.env[CPU_RATE_ENV] };
  try {
    process.env.AETHEL_HF_MEMORY_ROOT = tmp;
    process.env.SHIYAN_STORAGE_BACKEND = "filesystem";
    process.env.AETHEL_TENANT_KEYS = JSON.stringify({ "p61-test-tenant": createHash("sha256").update(KEY).digest("hex") });
    process.env[CPU_RATE_ENV] = TEST_RATE;
    const collection = await import("../src/app/api/v1/workloads/route");
    const exec = await import("../src/app/api/v1/workloads/[id]/execute/route");
    const options = submitOptionsOf(FAMILY_IDS, SIZE_LIMITS, SORT_DISTRIBUTIONS, WORKLOAD_LIMITS.maxSeed);
    const built = buildSubmission({ family: "int-matmul", size: "64", seed: "7", distribution: "", clientRequestId: defaultClientRequestId("int-matmul", "64", "7", "") }, options);
    if (!built.ok) throw new Error("form did not build");
    const sr = submitRequest(built.json, KEY);
    const submit = async () => { const res = await collection.POST(new Request("http://localhost" + sr.url, { method: "POST", headers: { ...sr.init.headers }, body: sr.init.body })); return { status: res.status, body: (await res.json()) as unknown }; };
    const s1 = await submit();
    const o1 = submitOutcomeOf(s1.status, s1.body);
    const id = o1.kind === "error" ? "" : o1.workloadId;
    const u1 = urlWithWorkloadId(base, id);
    check("F1", "submit 201 created: the returned id goes into the address bar as ?workload=<id>", s1.status === 201 && o1.kind === "created" && WORKLOAD_ID_INPUT_PATTERN.test(id) && u1 === "/workbench?workload=" + id && !u1.includes(KEY), String(s1.status) + " " + u1);
    const s2 = await submit();
    const o2 = submitOutcomeOf(s2.status, s2.body);
    check("F2", "resubmit 409 duplicate: the existing id goes into the address bar unchanged", s2.status === 409 && o2.kind === "duplicate" && o2.workloadId === id && urlWithWorkloadId(base + "?workload=" + id, o2.workloadId) === u1, String(s2.status));
    const er = executeRequest(id, KEY);
    const run = await exec.POST(new Request("http://localhost" + er.url, { method: "POST", headers: { ...er.init.headers } }), { params: Promise.resolve({ id }) });
    const summary = runSummaryOf((await run.json()) as unknown);
    check("F3", "run once: 201 and VERIFIED", run.status === 201 && summary !== null && summary.verified && summary.state === "VERIFIED", String(run.status) + " " + (summary?.state ?? "none"));
    // reload: the panel reads ?workload= from the URL (urlId) when nothing was typed
    const reloaded = new URL("http://localhost" + u1).searchParams.get("workload") ?? "";
    check("F4", "after a reload the URL's workload parameter is the id and is accepted by the panel's id rule", reloaded === id && WORKLOAD_ID_INPUT_PATTERN.test(reloaded));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    if (saved.keys === undefined) delete process.env.AETHEL_TENANT_KEYS; else process.env.AETHEL_TENANT_KEYS = saved.keys;
    if (saved.rootDir === undefined) delete process.env.AETHEL_HF_MEMORY_ROOT; else process.env.AETHEL_HF_MEMORY_ROOT = saved.rootDir;
    if (saved.backend === undefined) delete process.env.SHIYAN_STORAGE_BACKEND; else process.env.SHIYAN_STORAGE_BACKEND = saved.backend;
    if (saved.rate === undefined) delete process.env[CPU_RATE_ENV]; else process.env[CPU_RATE_ENV] = saved.rate;
  }

  // P — panel source rules
  const panel = readFileSync(join(root, PANEL), "utf8");
  const view = readFileSync(join(root, VIEW), "utf8");
  check("P1", "after a successful submit (201 or 409 duplicate, both return an id) the address bar is synced with the returned id",
    /if \(outcome\.kind === "error"\) \{ setError\(outcome\.message\); return; \}\s*setTypedId\(outcome\.workloadId\);\s*syncUrlWorkload\(outcome\.workloadId\);/.test(panel));
  check("P2", "typing in the workload id field syncs the address bar with the typed value", panel.includes("onChange={(e) => changeWorkloadId(e.target.value)}") && /function changeWorkloadId\(value: string\) \{\s*setTypedId\(value\);\s*syncUrlWorkload\(value\);\s*\}/.test(panel));
  const sync = /function syncUrlWorkload\(id: string\) \{[\s\S]*?\n  \}/.exec(panel)?.[0] ?? "";
  check("P3", "the address bar is written only with history.replaceState (no pushState, no router, no navigation or refetch), keeping history.state, and only when it changes",
    (panel.match(/history\.replaceState\(/g) ?? []).length === 1 && sync.includes("window.history.replaceState(window.history.state, \"\", next)") && sync.includes("if (next !== current)") &&
    sync.includes("urlWithWorkloadId(window.location.href, id)") && !/history\.pushState|useRouter|router\.(push|replace|refresh)|location\.(href\s*=|assign|replace)|location\.search\s*=/.test(panel + view));
  check("P4", "the URL is read only through the existing useSyncExternalStore hook (server snapshot empty), never during server render elsewhere",
    (panel.match(/window\./g) ?? []).length === (panel.match(/window\.location|window\.history/g) ?? []).length && panel.includes("useSyncExternalStore(noSubscribe, read, () => \"\")") &&
    !/useSearchParams/.test(panel) && (sync.match(/window\./g) ?? []).length === 6);
  check("P5", "key input unchanged: type=password, autoComplete=off, no name attribute; key in React state only", /type="password"/.test(panel) && !/\sname=/.test(panel) && (panel.match(/autoComplete="off"/g) ?? []).length >= 5 && panel.includes('const [tenantKey, setTenantKey] = useState("")'));
  check("P6", "no key in browser storage, cookies, console or the URL: the only URL write takes the workload id, and the helper takes no key",
    !/localStorage|sessionStorage|document\.cookie|console\./.test(panel + view) && !/syncUrlWorkload\([^)]*(tenantKey|key)/.test(panel) && !/urlWithWorkloadId\([^)]*(tenantKey|KEY|key)/.test(panel) &&
    /export function urlWithWorkloadId\(href: string, workloadId: string\)/.test(view));
  const clearBody = /function clear\(\) \{[\s\S]*?\n  \}/.exec(panel)?.[0] ?? "";
  check("P7", "Clear still wipes the key and results and keeps the id (and so the address bar)", /setTenantKey\(""\)/.test(clearBody) && /setRuns\(\[\]\)/.test(clearBody) && !/setTypedId|syncUrlWorkload|history/.test(clearBody));
  check("P8", "Run gating unchanged: disabled={busy || !idOk}; the button keeps the Working… label while busy", panel.includes("disabled={busy || !idOk}") && panel.includes('{busy ? "Working…" : runCount === 1 ? "Run once" : "Run " + runCount + " times"}'));
  check("P9", "hint rendered next to Run and wired with aria-describedby; data-run-hint marks its kind", panel.includes("aria-describedby={runHint ? runHint.id : undefined}") && panel.includes("const runHint = runHintOf(idOk, tenantKey.length > 0)") && panel.includes("data-run-hint={runHint.kind}") && panel.includes("{runHint.text}"));
  check("P10", "data-run-count attribute kept", panel.includes("<select data-run-count"));
  check("P11", "requests unchanged: exactly 3 fetch calls through the builders", (panel.match(/fetch\(/g) ?? []).length === 3);
  check("P12", "pipeline links and boundary strip kept", panel.includes("stageLinks(workloadId)") && panel.includes("PIPELINE_LINKS.map") && panel.includes("COST_BOUNDARY_LINES.map"));

  // C — earlier Phase 6 assertions still hold in the Phase 6 check (only P4 narrowed and file scope extended)
  const p6 = readFileSync(join(root, P6_CHECK), "utf8");
  const p6base = git("show", P61_BASE + ":" + P6_CHECK).split("\n");
  const p6now = p6.split("\n");
  const p6removed = p6base.filter((l) => !p6now.includes(l) && !p6now.some((n) => (n.includes("isPhase9Approved") || n.includes("010_shiyan_customer_byob_runners.sql")) && l.trim().startsWith(n.trim().slice(0, 12))));
  check("C1", "Phase 6 check: the only removed lines are the old P4 assertion and its allowlist line (narrowed P4, extended scope)",
    p6removed.every((l) => l.includes('check("P4"') || l.includes("history\\.(push|replace)State") || l.trim() === "const PHASE6_EDITED = [" || l.includes("const outside = changed.filter") || l.includes('"scripts/check-customer-execution-v1-phase5.ts",')), p6removed.map((l) => l.trim().slice(0, 80)).join(" | ") || "0");
  check("C2", "Phase 6 check P4 still forbids storage, cookies, console, pushState and location.href writes, and now allows only the id-only replaceState",
    p6.includes("!/localStorage|sessionStorage|document\\.cookie|console\\.|history\\.pushState|location\\.href\\s*=/.test(panel + view)") && p6.includes("replaceState"));

  // B/S — scope
  let changed: string[] = [];
  try { changed = git("diff", "--name-only", P61_BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
  let pageSame = false;
  try { pageSame = git("diff", "--name-only", P61_BASE, "--", PAGE) === "" && git("hash-object", PAGE) === git("rev-parse", P61_BASE + ":" + PAGE); } catch { pageSame = false; }
  check("B1", PAGE + " is byte-identical to base 852a2f2b", pageSame);
  const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
  const serverTouched = changed.filter((p) => !isPhase9Approved(p) && (p.startsWith("src/app/api/") || p.startsWith("db/") || (p.startsWith("src/lib/customer-execution/") && p !== VIEW)));
  check("B2", "zero server-side edits: no API route, no existing customer-execution module, no migration (no 010)", serverTouched.length === 0 && !readdirSync(join(root, "db/migrations")).some((m) => m.startsWith("010") && m !== "010_shiyan_customer_byob_runners.sql"), serverTouched.join(", ") || "0");
  check("B3", "no payment, invoice or billing write", !/stripe|createInvoice|charge\(|INSERT/i.test(panel + view));
  const touched = changed.filter((p) => PROTECTED.some((pre) => p === pre || p.startsWith(pre)) && !LATER_PHASE_FILES.includes(p));
  check("S1", "no protected path changed (all /workbench pages and layout, server wrapper, Phase 1–5 modules, API routes, migrations, sealed areas)", touched.length === 0, touched.join(", ") || "0");
  const outside = changed.filter((p) => !PHASE61_FILES.includes(p) && !PHASE61_EDITED.includes(p) && !LATER_PHASE_FILES.includes(p));
  check("S2", "only the declared Phase 6.1 files are added or changed", outside.length === 0, outside.join(", ") || String(changed.length) + " files");
  const banned: [RegExp, string][] = [[/\bLayer\b/, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"], [/silicon/i, "silicon"]];
  const boundaryLine = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
  for (const f of [VIEW, PANEL, DOC, SELF]) {
    let text = "";
    try { text = readFileSync(join(root, f), "utf8"); } catch { check("S3", f + " exists", false); continue; }
    const scan = (f === SELF ? text.replace(/const banned[^\n]*\n/, "") : text).split("\n").filter((l) => !boundaryLine.test(l)).join("\n");
    const hits = banned.filter(([re]) => re.test(scan)).map(([, n]) => n);
    check("S3", f + " has no banned terms (boundary-strip lines excepted)", hits.length === 0, hits.join(","));
  }
  const doc = (() => { try { return readFileSync(join(root, DOC), "utf8"); } catch { return ""; } })();
  check("S4", "doc states the base, the id-only URL rule and the boundaries", doc.includes("852a2f2b") && doc.includes("history.replaceState") && doc.includes("Physical board") && doc.includes("LOCKED (0 of 5)"));

  const failed = results.filter((x) => !x.pass);
  for (const x of results) console.log((x.pass ? "PASS " : "FAIL ") + x.id + "  " + x.name + (x.detail ? "  [" + x.detail + "]" : ""));
  console.log("\ncheck-customer-execution-v1-phase6-1: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => { console.error("check-customer-execution-v1-phase6-1 crashed:", error instanceof Error ? error.stack ?? error.message : String(error)); process.exit(1); });
