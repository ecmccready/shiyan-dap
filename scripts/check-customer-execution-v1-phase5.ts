/**
 * TEST ONLY. Customer Execution v1, Phase 5 acceptance check: measured cost of verified runs on the existing Paid
 * conversion step (/workbench/convert), at a CPU rate configured by ONE server env var (AETHEL_CPU_RATE_USD_PER_CPU_SECOND).
 * Covers: strict rate parsing (unset, invalid, valid), the pure cost math against the real captured GET responses of every
 * shape (Phase 1 no runs, Phase 2, Phase 3 policy /1, Phase 3.1 policy /2; scripts/customer-execution-v1-phase4-responses.json),
 * a fresh end-to-end run of this code (filesystem backend, throwaway test tenant, rate set / unset / invalid, 401, 404),
 * the key-handling rules in the panel source, the byte-identical convert page (mounted by a route layout), no billing
 * writes, boundary strings, banned terms and file scope. The test rate below is a throwaway TEST value, not a price.
 * Offline: no network. Writes only to a temporary directory it creates and removes.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase5.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  COST_BOUNDARY_LINES, COST_PANEL_ID, COST_RATE_CONTRACT, CPU_RATE_ENV, MEASURED_COST_LABEL, NO_RATE_CONFIGURED, costRateConfig, costUsd, costViewOf,
  differenceSentence, formatUsd, parseCpuRate, rateViewOf,
} from "../src/lib/customer-execution/cost";
import { PIPELINE_LINKS } from "../src/lib/customer-execution/evidence-view";

const root = resolve(join(import.meta.dirname, ".."));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") { results.push({ id, name, pass, detail }); }
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);
const close = (a: number | null | undefined, b: number) => typeof a === "number" && Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b));

/** Phase 5 base: main after Phase 4 (PR #147). Pinned so the check keeps working after Phase 5 lands on main. */
const P5_BASE = "9fcb04601dec5cf6a69ba26735ab1caac642cb70";
const COST = "src/lib/customer-execution/cost.ts";
const PANEL = "src/components/customer-execution/MeasuredCostEvidence.tsx";
const LAYOUT = "src/app/workbench/convert/layout.tsx";
const CONVERT = "src/app/workbench/convert/page.tsx";
const DOC = "docs/customer-execution-v1-phase5.md";
const SELF = "scripts/check-customer-execution-v1-phase5.ts";
const SAMPLES = "scripts/customer-execution-v1-phase4-responses.json";
const PHASE5_FILES = [COST, PANEL, LAYOUT, DOC, SELF];
/** Declared edits: the two read-time GET fields (http.ts: cost_rate; events.ts: execution.measured_cpu) and allowlist lines in the Phase 1–4 checks. */
const PHASE5_EDITED = [
  "src/lib/customer-execution/http.ts", "src/lib/customer-execution/events.ts",
  "scripts/check-customer-execution-v1.ts", "scripts/check-customer-execution-v1-phase2.ts", "scripts/check-customer-execution-v1-phase3.ts",
  "scripts/check-customer-execution-v1-phase3-1.ts", "scripts/check-customer-execution-v1-phase4.ts",
];
/** Later phases (file-scope allowlist only; each later check scans and protects its own files). */
const LATER_PHASE_FILES = [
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
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/app/api/", "reports/", "src/acv/",
  "fixtures/", "README.md", "package.json", "package-lock.json", "tsconfig.tsbuildinfo", "src/lib/aethel-scp-shadow/", "src/lib/aethel-scp-stub/",
  "src/core/", "db/migrations/", "src/lib/customer-execution/contract.ts", "src/lib/customer-execution/record.ts", "src/lib/customer-execution/store.ts",
  "src/lib/customer-execution/service.ts", "src/lib/customer-execution/index.ts", "src/lib/customer-execution/event-store.ts",
  "src/lib/customer-execution/execute.ts", "src/lib/customer-execution/arm-selection.ts", "src/lib/customer-execution/evidence-view.ts",
  "src/components/customer-execution/MeasuredExecutionEvidence.tsx", "src/app/workbench/proof/page.tsx", "src/app/workbench/acceptance/",
  CONVERT, "src/components/aethel-v1/",
];
/** TEST ONLY rate (USD per CPU-second) and throwaway test tenant key. Neither is a real price or credential. */
const TEST_RATE = "0.00004";
const TEST_RATE_N = 0.00004;
const KEY = "phase5-test-only-key-0123456789";

function withRate(body: unknown, rateRaw: string | undefined): Json {
  return { ...obj(body), cost_rate: costRateConfig(rateRaw === undefined ? {} : { [CPU_RATE_ENV]: rateRaw }) };
}

async function main() {
  // U — rate parsing and declared config (pure)
  const unset = [undefined, "", "   "].map((r) => parseCpuRate(r));
  check("U1", "unset rate: undefined, empty or blank -> status unset, value null", unset.every((p) => p.status === "unset" && p.value === null));
  const badInputs = ["abc", "-1", "0", "0.0", "+0.5", "Infinity", "NaN", "1e999", "0x10", "1,000", "$0.01", "0.01 USD", "1e-400"];
  const bad = badInputs.map((r) => ({ r, p: parseCpuRate(r) }));
  check("U2", "invalid rate: non-numeric, signed, zero, infinite, hex, separators, units, underflow -> invalid, value null", bad.every((x) => x.p.status === "invalid" && x.p.value === null), bad.filter((x) => x.p.status !== "invalid").map((x) => x.r).join(","));
  const good = [["0.00004", 0.00004], ["4e-5", 0.00004], [" 2.5 ", 2.5], [".5", 0.5]] as const;
  check("U3", "valid rate: finite positive decimal (with optional exponent) parses exactly", good.every(([r, n]) => { const p = parseCpuRate(r); return p.status === "configured" && p.value === n; }));
  const cfgUnset = costRateConfig({}), cfgBad = costRateConfig({ [CPU_RATE_ENV]: "not-a-rate-SENTINEL" }), cfgOk = costRateConfig({ [CPU_RATE_ENV]: TEST_RATE });
  check("U4", "declared config: unset -> configured false, rate null, note says no rate configured", cfgUnset.contract === COST_RATE_CONTRACT && !cfgUnset.configured && cfgUnset.usd_per_cpu_second === null && cfgUnset.currency === null && cfgUnset.status === "unset" && cfgUnset.note.startsWith(NO_RATE_CONFIGURED));
  check("U5", "declared config: invalid -> configured false, the raw env text is never echoed", !cfgBad.configured && cfgBad.status === "invalid" && cfgBad.usd_per_cpu_second === null && !JSON.stringify(cfgBad).includes("SENTINEL"));
  check("U6", "declared config: valid -> configured, USD per CPU-second, billing none, env var named", cfgOk.configured && cfgOk.usd_per_cpu_second === TEST_RATE_N && cfgOk.currency === "USD" && cfgOk.unit === "USD per CPU-second" && cfgOk.billing === "none" && cfgOk.env_var === "AETHEL_CPU_RATE_USD_PER_CPU_SECOND");
  check("U7", "costUsd = metered_cpu_ms / 1000 × rate; null when the rate or the measurement is missing or negative", close(costUsd(15.411, TEST_RATE_N), 15.411 / 1000 * TEST_RATE_N) && costUsd(15.411, null) === null && costUsd(null, TEST_RATE_N) === null && costUsd(-1, TEST_RATE_N) === null && costUsd(5, 0) === null);
  check("U8", "formatUsd: 4 significant digits, no exponent notation", formatUsd(6.1644e-7) === "$0.0000006164" && formatUsd(0) === "$0" && formatUsd(-0.000012345) === "-$0.00001235" && formatUsd(null) === "not recorded");
  check("U9", "rate view: missing or malformed cost_rate block counts as no rate configured", rateViewOf({}).label === NO_RATE_CONFIGURED && rateViewOf({ cost_rate: { contract: COST_RATE_CONTRACT, status: "configured", configured: true, usd_per_cpu_second: -1 } }).usdPerCpuSecond === null && rateViewOf({ cost_rate: { contract: COST_RATE_CONTRACT, status: "configured", configured: true, usd_per_cpu_second: Infinity } }).usdPerCpuSecond === null);

  // C — cost math on the real captured responses of every shape
  const samples = obj(JSON.parse(readFileSync(join(root, SAMPLES), "utf8")));
  const body = (k: string) => obj(obj(samples[k]).body);
  for (const k of ["phase1_no_runs", "phase2", "phase3_v1", "phase3_1_v2"]) {
    const m = costViewOf(withRate(body(k), undefined));
    const ok = m.ok && m.view.rate.label === NO_RATE_CONFIGURED && (m.view.latest === null || m.view.latest.costUsd === null) && m.view.total.costUsd === null && (m.view.arms === null || m.view.arms.rows.every((r) => r.medianCostUsd === null));
    check("C0-" + k, k + ": rate unset -> 'no rate configured' and no cost anywhere", ok);
    const n = costViewOf(body(k));
    check("C1-" + k, k + ": GET without a cost_rate block (pre-Phase 5 server) -> 'no rate configured', rate status 'not served'", n.ok && n.view.rate.status === "not served" && n.view.total.costUsd === null);
    const bad2 = costViewOf(withRate(body(k), "-5"));
    check("C2-" + k, k + ": invalid rate -> 'no rate configured' and no cost", bad2.ok && bad2.view.rate.status === "invalid" && bad2.view.total.costUsd === null && (bad2.view.latest === null || bad2.view.latest.costUsd === null));
  }
  const p1 = costViewOf(withRate(body("phase1_no_runs"), TEST_RATE));
  check("C3", "zero verified runs (captured Phase 1 shape): no latest run, no per-arm rows, no total recorded", p1.ok && p1.view.latest === null && p1.view.verifiedRuns === 0);
  const raw2 = obj(obj(obj(body("phase2").execution).latest_run).execution);
  const p2 = costViewOf(withRate(body("phase2"), TEST_RATE));
  check("C4", "Phase 2-style response: latest verified run cost = its metered_cpu_ms × rate; no per-arm comparison", p2.ok && p2.view.arms === null && !!p2.view.latest && close(p2.view.latest.costUsd, Number(raw2.metered_cpu_ms) / 1000 * TEST_RATE_N));
  const ac1 = obj(obj(body("phase3_v1").execution).arm_comparison);
  const p3 = costViewOf(withRate(body("phase3_v1"), TEST_RATE));
  const rows1 = arr(ac1.arms);
  check("C5", "policy /1 response: per-arm median cost = median_metered_cpu_ms × rate (verified samples only); status 'not recorded' is shown as such",
    p3.ok && !!p3.view.arms && p3.view.arms.policy === "aethel.arm-select/1" && p3.view.arms.bestArmStatus === "not recorded" &&
    p3.view.arms.rows.every((r, i) => r.arm === rows1[i].arm && (Number(rows1[i].verified_samples) > 0 ? close(r.medianCostUsd, Number(rows1[i].median_metered_cpu_ms) / 1000 * TEST_RATE_N) : r.medianCostUsd === null)));
  const ac2 = obj(obj(body("phase3_1_v2").execution).arm_comparison);
  const rows2 = arr(ac2.arms);
  const p31 = costViewOf(withRate(body("phase3_1_v2"), TEST_RATE));
  const bestRaw = rows2.find((r) => r.arm === ac2.best_arm), refRaw = rows2.find((r) => r.arm === ac2.reference_arm);
  const d = p31.ok && p31.view.arms ? p31.view.arms.bestVsReference : null;
  check("C6", "policy /2 response: settled status visible; best-vs-reference = measured difference of the two verified medians × rate",
    p31.ok && !!p31.view.arms && p31.view.arms.bestArmStatus === "settled" && p31.view.arms.referenceArm === "mm-ijk-baseline" && !!d && !!bestRaw && !!refRaw &&
    close(d.bestMedianCostUsd, Number(bestRaw.median_metered_cpu_ms) / 1000 * TEST_RATE_N) && close(d.referenceMedianCostUsd, Number(refRaw.median_metered_cpu_ms) / 1000 * TEST_RATE_N) &&
    close(d.differenceUsd, (Number(bestRaw.median_metered_cpu_ms) - Number(refRaw.median_metered_cpu_ms)) / 1000 * TEST_RATE_N) && d.bestIsReference === (ac2.best_arm === ac2.reference_arm),
    d ? differenceSentence(d, String(ac2.best_arm), String(ac2.reference_arm)) : "no comparison");
  const unverified = JSON.parse(JSON.stringify(body("phase3_1_v2"))) as Json;
  const ulr = obj(obj(unverified.execution).latest_run);
  ulr.verified = false; ulr.state = "FAILED";
  const pu = costViewOf(withRate(unverified, TEST_RATE));
  check("C7", "an unverified latest run is excluded from cost (shown as excluded, no number)", pu.ok && !!pu.view.latest && pu.view.latest.costUsd === null && pu.view.latest.excludedReason !== null);
  const provisional = JSON.parse(JSON.stringify(body("phase3_1_v2"))) as Json;
  obj(obj(provisional.execution).arm_comparison).best_arm_status = "provisional";
  const pp = costViewOf(withRate(provisional, TEST_RATE));
  check("C8", "provisional status is carried through to the cost view", pp.ok && pp.view.arms?.bestArmStatus === "provisional");
  const sameRef = JSON.parse(JSON.stringify(body("phase3_1_v2"))) as Json;
  obj(obj(sameRef.execution).arm_comparison).best_arm = "mm-ijk-baseline";
  const ps = costViewOf(withRate(sameRef, TEST_RATE));
  check("C9", "best arm = reference arm: measured difference is 0 and the sentence makes no savings claim", ps.ok && !!ps.view.arms?.bestVsReference && ps.view.arms.bestVsReference.bestIsReference && ps.view.arms.bestVsReference.differenceUsd === 0 && /reference arm/.test(differenceSentence(ps.view.arms.bestVsReference, "mm-ijk-baseline", "mm-ijk-baseline")));
  check("C10", "not a workload body -> rejected", !costViewOf({ ok: false }).ok && !costViewOf(null).ok);

  // F — fresh end-to-end run of this code (filesystem backend, throwaway test tenant)
  const tmp = mkdtempSync(join(tmpdir(), "cust-exec-p5-"));
  const saved = { keys: process.env.AETHEL_TENANT_KEYS, rootDir: process.env.AETHEL_HF_MEMORY_ROOT, backend: process.env.SHIYAN_STORAGE_BACKEND, rate: process.env[CPU_RATE_ENV] };
  try {
    process.env.AETHEL_HF_MEMORY_ROOT = tmp;
    process.env.SHIYAN_STORAGE_BACKEND = "filesystem";
    process.env.AETHEL_TENANT_KEYS = JSON.stringify({ acme: createHash("sha256").update(KEY).digest("hex") });
    delete process.env[CPU_RATE_ENV];
    const collection = await import("../src/app/api/v1/workloads/route");
    const item = await import("../src/app/api/v1/workloads/[id]/route");
    const exec = await import("../src/app/api/v1/workloads/[id]/execute/route");
    const sub = obj(await (await collection.POST(new Request("http://localhost/api/v1/workloads", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + KEY }, body: JSON.stringify({ contract_version: "aethel.workload/1", client_request_id: "p5", workload: { family: "int-matmul", size: 64, seed: 7 }, label: null }) }))).json());
    const id = String(sub.workload_id);
    const get = async (key: string, wid = id) => { const res = await item.GET(new Request("http://localhost/x", { headers: { authorization: "Bearer " + key } }), { params: Promise.resolve({ id: wid }) }); return { status: res.status, text: await res.text() }; };
    const g0 = await get(KEY);
    const b0 = obj(JSON.parse(g0.text));
    const mc0 = obj(obj(b0.execution).measured_cpu);
    const v0 = costViewOf(b0);
    check("F1", "fresh workload, zero runs, rate unset: GET 200 declares cost_rate unset and measured_cpu {0, 0}", g0.status === 200 && obj(b0.cost_rate).status === "unset" && mc0.verified_runs_metered === 0 && mc0.metered_cpu_ms_total === 0 && v0.ok && v0.view.rate.label === NO_RATE_CONFIGURED && v0.view.total.costUsd === null);
    process.env[CPU_RATE_ENV] = TEST_RATE;
    const v0r = costViewOf(obj(JSON.parse((await get(KEY)).text)));
    check("F2", "zero verified runs with a rate set: total measured cost is $0, no latest run", v0r.ok && v0r.view.total.costUsd === 0 && v0r.view.latest === null);
    let sumCpu = 0;
    for (let i = 0; i < 3; i++) {
      const e = obj(await (await exec.POST(new Request("http://localhost/x", { method: "POST", headers: { authorization: "Bearer " + KEY } }), { params: Promise.resolve({ id }) })).json());
      sumCpu += Number(obj(obj(obj(e.execution).latest_run).execution).metered_cpu_ms);
    }
    const g3 = await get(KEY);
    const b3 = obj(JSON.parse(g3.text));
    const v3 = costViewOf(b3);
    const mc3 = obj(obj(b3.execution).measured_cpu);
    check("F3", "after 3 verified runs, rate set: measured_cpu sums the 3 runs' metered_cpu_ms; total cost = total × rate", g3.status === 200 && mc3.verified_runs_metered === 3 && close(Number(mc3.metered_cpu_ms_total), Math.round(sumCpu * 1000) / 1000) && v3.ok && close(v3.view.total.costUsd, Number(mc3.metered_cpu_ms_total) / 1000 * TEST_RATE_N), String(mc3.metered_cpu_ms_total) + " ms");
    check("F4", "fresh policy /2 data: latest cost, per-arm median costs and the provisional/settled status are all present", v3.ok && v3.view.latest?.costUsd !== null && !!v3.view.arms && (v3.view.arms.bestArmStatus === "provisional" || v3.view.arms.bestArmStatus === "settled") && v3.view.arms.rows.some((r) => r.medianCostUsd !== null));
    process.env[CPU_RATE_ENV] = "free-SENTINEL";
    const gi = await get(KEY);
    check("F5", "invalid env rate: GET still 200, cost_rate invalid, the raw value never appears in the response", gi.status === 200 && obj(obj(JSON.parse(gi.text)).cost_rate).status === "invalid" && !gi.text.includes("SENTINEL"));
    delete process.env[CPU_RATE_ENV];
    const gu = await get(KEY);
    const bu = obj(JSON.parse(gu.text));
    check("F6", "the rate is read-time config only: record_sha256 and the event chain head are identical with and without a rate", bu.record_sha256 === b3.record_sha256 && obj(obj(bu.execution).chain).head_event_sha256 === obj(obj(b3.execution).chain).head_event_sha256 && obj(obj(bu.execution).chain).length === 9);
    process.env[CPU_RATE_ENV] = TEST_RATE;
    const g401 = await get("wrong-test-key-0123456789abcdef");
    check("F7", "wrong key -> 401 and no cost_rate or workload data in the body", g401.status === 401 && !g401.text.includes("cost_rate") && !g401.text.includes(id));
    const g404 = await get(KEY, "wl-" + "0".repeat(32));
    check("F8", "unknown workload -> 404 and no cost_rate", g404.status === 404 && !g404.text.includes("cost_rate"));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    if (saved.keys === undefined) delete process.env.AETHEL_TENANT_KEYS; else process.env.AETHEL_TENANT_KEYS = saved.keys;
    if (saved.rootDir === undefined) delete process.env.AETHEL_HF_MEMORY_ROOT; else process.env.AETHEL_HF_MEMORY_ROOT = saved.rootDir;
    if (saved.backend === undefined) delete process.env.SHIYAN_STORAGE_BACKEND; else process.env.SHIYAN_STORAGE_BACKEND = saved.backend;
    if (saved.rate === undefined) delete process.env[CPU_RATE_ENV]; else process.env[CPU_RATE_ENV] = saved.rate;
  }

  // P — page placement and panel source rules
  const panel = readFileSync(join(root, PANEL), "utf8");
  const layout = readFileSync(join(root, LAYOUT), "utf8");
  const costSrc = readFileSync(join(root, COST), "utf8");
  let convertSame = false;
  try { convertSame = git("diff", "--name-only", P5_BASE, "--", CONVERT) === "" && !git("status", "--porcelain", "--", CONVERT); } catch { convertSame = false; }
  check("P1", CONVERT + " is byte-identical to the Phase 5 base; the cost panel is mounted by the route layout after {children}", convertSame && /\{children\}[\s\S]*<MeasuredCostEvidencePanel \/>/.test(layout) && !/"use client"/.test(layout));
  check("P2", "key input: type=password, autoComplete=off, no name attribute; form prevents native submit; Clear wipes the key",
    /type="password"/.test(panel) && (panel.match(/autoComplete="off"/g) ?? []).length >= 3 && !/\sname=/.test(panel) && panel.includes("e.preventDefault()") && /function clear\(\)\s*\{\s*setTenantKey\(""\)/.test(panel));
  check("P3", "key held in React state only: no browser storage, cookies, console or URL use of the key", !/localStorage|sessionStorage|document\.cookie|console\.|history\.(push|replace)State|location\.href\s*=/.test(panel) && panel.includes("useState(\"\")"));
  check("P4", "single request via evidenceRequest (same origin, Bearer header, no-store, credentials omitted); no POST, no other fetch", (panel.match(/fetch\(/g) ?? []).length === 1 && panel.includes("fetch(req.url, req.init)") && panel.includes("evidenceRequest(") && !/method:\s*"POST"/.test(panel + costSrc + layout));
  check("P5", "links back to the proof panel, says conversion is a human decision, next step back to Workspace A, full pipeline links",
    panel.includes("proofPanelHref(") && panel.includes("Conversion is a human decision") && panel.includes("href=\"/workspace\"") && panel.includes("PIPELINE_LINKS.map") &&
    JSON.stringify(PIPELINE_LINKS.map((p) => p.href)) === JSON.stringify(["/", "/workspace", "/workbench", "/workbench/proof", "/workbench/acceptance", "/workbench/convert", "/workspace"]));
  check("P6", "boundary strip: the seven boundary lines, verbatim, rendered on the panel", JSON.stringify(COST_BOUNDARY_LINES) === JSON.stringify(["CPU is the sole live customer execution substrate.", "GPU/TPU NOT_AVAILABLE.", "Virtual Silicon SIMULATION_ONLY.", "4D-SCP STUB_ONLY (shadow advisory only).", "Physical chip NOT_ESTABLISHED.", "Physical board \"needs real board\".", "Acquisition gate LOCKED (0 of 5)."]) && panel.includes("COST_BOUNDARY_LINES.map"));
  check("P7", "every cost is labelled 'measured, at the configured rate'; panel id; no projection/forecast/savings wording in the UI", MEASURED_COST_LABEL === "measured, at the configured rate" && COST_PANEL_ID === "measured-cost-evidence" && panel.includes("MEASURED_COST_LABEL") && !/projected|forecast|you (will )?save|savings of/i.test(panel.split("No projection, no forecast").join("")));
  check("P8", "the panel imports only the pure modules (no stores, fs, pg, tenant auth, env)", !/event-store|\/store"|node:|from "pg"|tenant-auth|process\.env/.test(panel + layout));
  check("P9", "the rate is server-only: never NEXT_PUBLIC_, read only in http.ts via costRateConfig", !/NEXT_PUBLIC_/.test(costSrc + panel + layout) && readFileSync(join(root, "src/lib/customer-execution/http.ts"), "utf8").includes("costRateConfig(deps.env ?? process.env)") && !/process\.env/.test(costSrc));

  // B — no billing writes, no rate value committed
  const migrations = readdirSync(join(root, "db/migrations"));
  check("B1", "no migration (no 010) and no new API route", !migrations.some((m) => m.startsWith("010") && m !== "010_shiyan_customer_byob_runners.sql") && !existsSync(join(root, "src/app/api/v1/cost")) && !existsSync(join(root, "src/app/api/v1/billing")));
  check("B2", "no DB, payment or invoice write in Phase 5 code", !/INSERT|\.append\(|stripe|createInvoice|charge\(/i.test(costSrc + panel + layout));
  let rateSet: string[] = [];
  try { rateSet = git("grep", "-l", "-E", CPU_RATE_ENV + "\\s*=\\s*[0-9.]", "--", ".", ":!docs/", ":!" + SELF).split("\n").filter(Boolean); } catch { rateSet = []; }
  const envFiles = readdirSync(root).filter((f) => f.startsWith(".env") || f === "vercel.json");
  const envHits = envFiles.filter((f) => readFileSync(join(root, f), "utf8").includes(CPU_RATE_ENV));
  check("B3", "the rate env var is not set anywhere in the repo (.env*, vercel.json, code); the user sets it in Vercel", rateSet.length === 0 && envHits.length === 0, rateSet.concat(envHits).join(", ") || "0");

  // S — static scope rules
  const banned: [RegExp, string][] = [[/\bLayer\b/, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"], [/silicon/i, "silicon"]];
  const boundaryLine = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
  for (const f of [COST, PANEL, LAYOUT, DOC, SELF, "src/lib/customer-execution/http.ts", "src/lib/customer-execution/events.ts"]) {
    let text = "";
    try { text = readFileSync(join(root, f), "utf8"); } catch { check("S1", f + " exists", false); continue; }
    const scan = (f === SELF ? text.replace(/const banned[^\n]*\n/, "") : text).split("\n").filter((l) => !boundaryLine.test(l)).join("\n");
    const hits = banned.filter(([re]) => re.test(scan)).map(([, n]) => n);
    check("S1", f + " has no banned terms (boundary-strip lines excepted)", hits.length === 0, hits.join(","));
  }
  let changed: string[] = [];
  try { changed = git("diff", "--name-only", P5_BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
  const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
  const touched = changed.filter((p) => !isPhase9Approved(p) && PROTECTED.some((pre) => p === pre || p.startsWith(pre)));
  check("S2", "no protected path changed (convert page, Phase 1–4 modules and pages, API routes, migrations, sealed areas)", touched.length === 0, touched.join(", ") || "0");
  const outside = changed.filter((p) => !PHASE5_FILES.includes(p) && !PHASE5_EDITED.includes(p) && !LATER_PHASE_FILES.includes(p));
  check("S3", "only the declared Phase 5 files are added or changed", outside.length === 0, outside.join(", ") || String(changed.length) + " files");
  check("S4", "test data holds no key material beyond the throwaway test key", !/Bearer [A-Za-z0-9]{20,}/.test(readFileSync(join(root, DOC), "utf8")));

  const failed = results.filter((x) => !x.pass);
  for (const x of results) console.log((x.pass ? "PASS " : "FAIL ") + x.id + "  " + x.name + (x.detail ? "  [" + x.detail + "]" : ""));
  console.log("\ncheck-customer-execution-v1-phase5: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => { console.error("check-customer-execution-v1-phase5 crashed:", error instanceof Error ? error.stack ?? error.message : String(error)); process.exit(1); });
