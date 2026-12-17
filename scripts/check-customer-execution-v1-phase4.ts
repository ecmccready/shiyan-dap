/**
 * TEST ONLY. Customer Execution v1, Phase 4 acceptance check: measured execution evidence on the existing proof
 * (/workbench/proof) and acceptance (/workbench/acceptance) pages. Covers the pure view model against real GET
 * responses of every shape the API has served (Phase 1 no runs, Phase 2, Phase 3 policy /1, Phase 3.1 policy /2,
 * captured from local filesystem-backend runs in scripts/customer-execution-v1-phase4-responses.json) plus a fresh
 * response from this code, error states, the key-handling rules in the panel source (React state only, no browser
 * storage, never in a URL), additive-only page edits, pipeline links, boundary strings, banned terms and file scope.
 * Offline: no network. Writes only to a temporary directory it creates and removes.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase4.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  BOUNDARY_LINES, EVIDENCE_PANEL_ID, MEASURED_LABEL, NO_RATE_LABEL, PIPELINE_LINKS, acceptanceSummaryOf, checkInputs, curlTemplate,
  errorMessage, evidenceRequest, evidenceViewOf, proofPanelHref, type EvidenceView,
} from "../src/lib/customer-execution/evidence-view";

const root = resolve(join(import.meta.dirname, ".."));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") { results.push({ id, name, pass, detail }); }
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);

const PANEL = "src/components/customer-execution/MeasuredExecutionEvidence.tsx";
const VIEW = "src/lib/customer-execution/evidence-view.ts";
const PROOF = "src/app/workbench/proof/page.tsx";
const ACCEPT = "src/app/workbench/acceptance/page.tsx";
const ACCEPT_LAYOUT = "src/app/workbench/acceptance/layout.tsx";
/** Phase 4 base: main after Phase 3.1 (PR #145). Pinned so the check keeps working after Phase 4 lands on main. */
const P4_BASE = "6664b3c07e66944daac72d47afc2afd309faae91";
const SAMPLES = "scripts/customer-execution-v1-phase4-responses.json";
const PHASE4_FILES = [VIEW, PANEL, PROOF, ACCEPT_LAYOUT, SAMPLES, "docs/customer-execution-v1-phase4.md", "scripts/check-customer-execution-v1-phase4.ts"];
const PHASE4_EDITED = ["scripts/check-customer-execution-v1.ts", "scripts/check-customer-execution-v1-phase2.ts", "scripts/check-customer-execution-v1-phase3.ts", "scripts/check-customer-execution-v1-phase3-1.ts"];
/** Later phases (file-scope allowlist only; each later check scans and protects its own files). */
const LATER_PHASE_FILES = [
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
  "src/lib/customer-execution/http.ts", "src/lib/customer-execution/events.ts" /* Phase 5: read-time cost_rate and measured_cpu on the GET */,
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
  "src/lib/customer-execution/service.ts", "src/lib/customer-execution/http.ts", "src/lib/customer-execution/index.ts", "src/lib/customer-execution/events.ts",
  "src/lib/customer-execution/event-store.ts", "src/lib/customer-execution/execute.ts", "src/lib/customer-execution/arm-selection.ts",
];

/** Checks a mapped view against the raw response fields it must copy verbatim. */
function sameAsRaw(v: EvidenceView, body: Json): boolean {
  const ex = obj(body.execution), lr = obj(ex.latest_run), lx = obj(lr.execution), spec = obj(obj(body.workload).workload);
  return v.workloadId === body.workload_id && v.recordSha256 === body.record_sha256 && v.family === spec.family && v.size === spec.size && v.seed === spec.seed &&
    v.runCount === ex.run_count && v.verifiedRuns === ex.verified_runs && v.chain.length === obj(ex.chain).length && v.chain.verified === (obj(ex.chain).verified === true) &&
    (Number(ex.run_count) === 0 ? v.latest === null : v.latest !== null && v.latest.executionMs === lx.execution_ms && v.latest.meteredCpuMs === lx.metered_cpu_ms && v.latest.outputSha256 === lx.output_sha256 && v.latest.arm === lx.arm && v.latest.state === lr.state);
}

async function main() {
  const samples = obj(JSON.parse(readFileSync(join(root, SAMPLES), "utf8")));
  const shapes: [string, string][] = [["phase1_no_runs", "phase1-no-runs"], ["phase2", "phase2"], ["phase3_v1", "phase3-policy-v1"], ["phase3_1_v2", "phase3.1-policy-v2"]];
  const views = new Map<string, EvidenceView>();
  for (const [key, shape] of shapes) {
    const s = obj(samples[key]);
    const m = evidenceViewOf(s.body);
    check("V-" + key, key + ": maps to shape " + shape + " and copies every shown field verbatim from the real response", s.status === 200 && m.ok && m.view.shape === shape && sameAsRaw(m.view, obj(s.body)), m.ok ? m.view.shape : m.message);
    if (m.ok) views.set(key, m.view);
    const u = obj(s.unauthorized), nf = obj(s.not_found);
    check("E-" + key, key + ": real 401 and 404 responses map to clear messages", u.status === 401 && nf.status === 404 && errorMessage(Number(u.status)).startsWith("401") && errorMessage(Number(nf.status)).startsWith("404"));
  }
  const p2 = views.get("phase2"), p3 = views.get("phase3_v1"), p31 = views.get("phase3_1_v2"), p1 = views.get("phase1_no_runs");
  check("V1", "Phase 2 data: no arm comparison (null), latest run and cost label shown", !!p2 && p2.comparison === null && p2.latest !== null && p2.latest.costLabel === NO_RATE_LABEL);
  check("V2", "Phase 3 /1 data: comparison present, best_arm_status 'not recorded', no spread", !!p3 && !!p3.comparison && p3.comparison.policy === "aethel.arm-select/1" && p3.comparison.bestArmStatus === "not recorded" && p3.comparison.hasSpread === false && p3.comparison.rows.every((r) => r.minMs === null && r.overlapsBest === null));
  const raw31 = arr(obj(obj(obj(samples.phase3_1_v2).body).execution).arm_comparison ? obj(obj(obj(obj(samples.phase3_1_v2).body).execution).arm_comparison).arms : []);
  check("V3", "Phase 3.1 /2 data: settled badge, spread and overlaps copied per arm, next selection with mode", !!p31 && !!p31.comparison && p31.comparison.bestArmStatus === "settled" && p31.comparison.hasSpread && !!p31.comparison.nextSelection &&
    p31.comparison.rows.every((r, i) => r.arm === raw31[i].arm && r.samples === raw31[i].verified_samples && r.medianMs === raw31[i].median_execution_ms && r.minMs === raw31[i].min_execution_ms && r.maxMs === raw31[i].max_execution_ms && r.minCpuMs === raw31[i].min_metered_cpu_ms && r.maxCpuMs === raw31[i].max_metered_cpu_ms && r.overlapsBest === raw31[i].overlaps_best));
  check("V4", "Phase 1 only (no runs): no latest run, status none", !!p1 && p1.latest === null && p1.runCount === 0);
  check("V5", "every captured output hash is the live spec's 92f4c50f…", [p2, p3, p31].every((v) => v?.latest?.outputSha256?.startsWith("92f4c50f")));
  const sum = p31 ? acceptanceSummaryOf(p31) : null;
  check("V6", "acceptance summary: verified runs, settled arm, chain verified", !!sum && sum.verifiedRuns === 13 && sum.armStatus === "settled" && sum.chainVerified && sum.chainLength === 39 && sum.arm === p31?.comparison?.bestArm);
  const unavail = evidenceViewOf({ ok: true, workload_id: "wl-" + "a".repeat(32), record_sha256: "b".repeat(64), workload: { workload: { family: "int-matmul", size: 8, seed: 1 }, lifecycle: { state: "SUBMITTED" } }, execution: { available: false, code: "STORE_UNAVAILABLE", reason: "Workload event storage is unavailable" } });
  check("V7", "execution unavailable (store down) is shown as such, no numbers", unavail.ok && unavail.view.shape === "execution-unavailable" && unavail.view.latest === null && unavail.view.unavailableReason !== null);
  check("V8", "non-workload bodies are rejected", !evidenceViewOf({ ok: false, code: "NOT_FOUND" }).ok && !evidenceViewOf("x").ok);

  // Fresh response from this code (same request the panel makes, via the route handler)
  const tmp = mkdtempSync(join(tmpdir(), "cust-exec-v1-p4-"));
  const saved = { keys: process.env.AETHEL_TENANT_KEYS, rootDir: process.env.AETHEL_HF_MEMORY_ROOT, backend: process.env.SHIYAN_STORAGE_BACKEND };
  try {
    const KEY = "acme-key-0123456789abcdef";
    process.env.AETHEL_HF_MEMORY_ROOT = tmp;
    process.env.SHIYAN_STORAGE_BACKEND = "filesystem";
    process.env.AETHEL_TENANT_KEYS = JSON.stringify({ acme: createHash("sha256").update(KEY).digest("hex") });
    const collection = await import("../src/app/api/v1/workloads/route");
    const item = await import("../src/app/api/v1/workloads/[id]/route");
    const exec = await import("../src/app/api/v1/workloads/[id]/execute/route");
    const sub = obj(await (await collection.POST(new Request("http://localhost/api/v1/workloads", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + KEY }, body: JSON.stringify({ contract_version: "aethel.workload/1", client_request_id: "p4", workload: { family: "int-matmul", size: 64, seed: 7 }, label: null }) }))).json());
    const id = String(sub.workload_id);
    for (let i = 0; i < 3; i++) await exec.POST(new Request("http://localhost/x", { method: "POST", headers: { authorization: "Bearer " + KEY } }), { params: Promise.resolve({ id }) });
    const req = evidenceRequest(id, KEY);
    const res = await item.GET(new Request("http://localhost" + req.url, { method: req.init.method, headers: req.init.headers }), { params: Promise.resolve({ id }) });
    const m = evidenceViewOf(await res.json());
    check("F1", "the panel's exact request returns 200 and maps to a /2 view (provisional after 3 runs)", res.status === 200 && m.ok && m.view.shape === "phase3.1-policy-v2" && m.view.comparison?.bestArmStatus === "provisional" && m.view.verifiedRuns === 3);
    const bad = await item.GET(new Request("http://localhost" + req.url, { headers: { Authorization: "Bearer wrong-key-000000000000000000" } }), { params: Promise.resolve({ id }) });
    check("F2", "wrong key: 401 -> 'check key' message", bad.status === 401 && errorMessage(bad.status).includes("not accepted"));
  } finally {
    if (saved.keys === undefined) delete process.env.AETHEL_TENANT_KEYS; else process.env.AETHEL_TENANT_KEYS = saved.keys;
    if (saved.rootDir === undefined) delete process.env.AETHEL_HF_MEMORY_ROOT; else process.env.AETHEL_HF_MEMORY_ROOT = saved.rootDir;
    if (saved.backend === undefined) delete process.env.SHIYAN_STORAGE_BACKEND; else process.env.SHIYAN_STORAGE_BACKEND = saved.backend;
    rmSync(tmp, { recursive: true, force: true });
  }

  // K — key handling
  const key = "secret-tenant-key-XYZ-0123456789";
  const wid = "wl-" + "c".repeat(32);
  const rq = evidenceRequest(wid, key);
  check("K1", "request: same-origin relative URL without the key; key only in the Authorization header; no cookies; no-store", rq.url === "/api/v1/workloads/" + wid && !rq.url.includes(key) && rq.init.headers.Authorization === "Bearer " + key && rq.init.credentials === "omit" && rq.init.cache === "no-store");
  check("K2", "links and curl template never carry a key (curl uses the $TENANT_API_KEY placeholder)", !proofPanelHref(wid).includes("key") && proofPanelHref(wid) === "/workbench/proof?workload=" + wid + "#" + EVIDENCE_PANEL_ID && curlTemplate("https://x", wid).includes("$TENANT_API_KEY") && !curlTemplate("https://x", wid).includes(key));
  check("K3", "input checks reject malformed ids/keys before any request, without echoing the key", checkInputs("wl-bad", key) !== null && checkInputs(wid, "short") !== null && checkInputs(wid, key) === null && !String(checkInputs(wid, "bad key!")).includes("bad key!"));
  const panel = readFileSync(join(root, PANEL), "utf8");
  const viewSrc = readFileSync(join(root, VIEW), "utf8");
  check("K4", "panel and view source reference no browser storage or cookies", !/localStorage|sessionStorage|document\.cookie|indexedDB|caches\./.test(panel + viewSrc));
  check("K5", "panel never logs or reports (no console, no analytics/beacon)", !/console\.|sendBeacon|gtag\(|analytics\.|dataLayer/.test(panel + viewSrc));
  check("K6", "key input is type=password with autoComplete off; inputs have no name attribute; form submit is prevented", panel.split("\n").some((l) => l.includes('type="password"') && l.includes('autoComplete="off"')) && !/\sname=/.test(panel) && panel.includes("e.preventDefault()"));
  check("K7", "the key never touches a URL in the panel (no history/location writes, no query building with the key)", !/history\.(push|replace)State|location\.(href|assign|replace)\s*=|searchParams\.set/.test(panel) && !/tenantKey[^\n]*\?/.test(panel.replace(/tenantKey\s*\?\?/g, "")));
  check("K8", "fetch goes only through evidenceRequest (one fetch call) and Clear wipes key and data", (panel.match(/fetch\(/g) ?? []).length === 1 && panel.includes("fetch(req.url, req.init)") && /function clear\(\)\s*\{\s*setTenantKey\(""\);\s*setView\(null\);/.test(panel));
  check("K9", "error messages cover 401, 404, 503 and network", errorMessage(401).startsWith("401") && errorMessage(404).startsWith("404") && errorMessage(503).startsWith("503") && errorMessage("network").startsWith("Network error"));

  // P — existing journey pages: additive only, original sections intact, panels mounted
  for (const [page, mount] of [[PROOF, "<MeasuredExecutionEvidencePanel />"]] as const) {
    const before = git("show", P4_BASE + ":" + page).split("\n");
    const after = readFileSync(join(root, page), "utf8").split("\n");
    let j = 0;
    for (const line of after) if (j < before.length && line === before[j]) j++;
    const added = after.filter((l) => !before.includes(l)).map((l) => l.trim());
    check("P1", page + ": every original line still present in the original order (nothing removed or reordered)", j === before.length, j + "/" + before.length);
    check("P2", page + ": only the import and the panel mount lines are added", added.length > 0 && added.every((l) => l === mount || l.startsWith("import { MeasuredExecutionEvidence")), added.join(" | "));
  }
  const proof = readFileSync(join(root, PROOF), "utf8"), accept = readFileSync(join(root, ACCEPT), "utf8"), acceptLayout = readFileSync(join(root, ACCEPT_LAYOUT), "utf8");
  check("P2a", ACCEPT + ": byte-identical to the Phase 4 base (the existing evidence-entry gates keep holding); the summary is mounted by the route layout", git("diff", "--name-only", P4_BASE, "--", ACCEPT).trim() === "");
  check("P3", "proof page keeps its sections (proof pack, export, flywheel, platform contract, telemetry, drift review, auto proof, stream harness)", ["High-entropy proof pack", "Export proof pack", "Founder Reference Flywheel (Live)", "Platform contract", "Live telemetry", "Drift review", "Automated proof", "Live middleware", "Auto proof", "Stream harness", "/workbench/flywheel"].every((s) => proof.includes(s)));
  check("P4", "acceptance page keeps its sections (seven-step contract, Run acceptance, the existing evidence entry) and the summary is mounted after them", ["Acceptance: Self() uses approved experience", "Seven-step contract", "Run acceptance", "<VirtualSiliconEvidenceEntry />"].every((s) => accept.includes(s)) && acceptLayout.indexOf("<MeasuredExecutionEvidenceSummary />") > acceptLayout.indexOf("{children}") && acceptLayout.indexOf("{children}") > 0 && /^export default function AcceptanceLayout/m.test(acceptLayout) && (acceptLayout.match(/^export /gm) ?? []).length === 1);
  check("P5", "proof panel mounted in the loaded, loading and error states; after every existing section when loaded", (proof.match(/<MeasuredExecutionEvidencePanel \/>/g) ?? []).length === 3 && proof.lastIndexOf("<MeasuredExecutionEvidencePanel />") > proof.indexOf("Stream harness"));
  check("P6", "pipeline links back into the journey (Commercial Entry, Workspace A, Workbench B, Proof, Acceptance, Paid conversion, back to Workspace A)", JSON.stringify(PIPELINE_LINKS.map((p) => p.href)) === JSON.stringify(["/", "/workspace", "/workbench", "/workbench/proof", "/workbench/acceptance", "/workbench/convert", "/workspace"]) && panel.includes("<PipelineLinks") && panel.includes("href=\"/workbench/convert\"") && panel.includes("proofPanelHref("));
  check("P7", "boundary strip text and measured label", JSON.stringify(BOUNDARY_LINES) === JSON.stringify(["CPU is the sole live customer execution substrate.", "4D-SCP STUB_ONLY (shadow advisory only, not used in these runs).", "Physical board: \"needs real board\".", "Acquisition gate: LOCKED (0 of 5)."]) && MEASURED_LABEL === "Measured on server CPU (Vercel serverless)" && panel.includes("<BoundaryStrip"));
  check("P8", "'How to verify independently' section present with the curl template and hash explanation", panel.includes("How to verify independently") && panel.includes("curlTemplate(") && panel.includes("prev_event_sha256"));
  check("P9", "the panel imports only the pure view model (no server modules: stores, fs, pg, tenant auth)", !/event-store|\/store"|node:|from "pg"|tenant-auth|customer-execution"/.test(panel));

  // S — static scope rules
  const banned: [RegExp, string][] = [[/\bLayer\b/, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"], [/silicon/i, "silicon"]];
  const boundaryLine = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
  for (const f of [VIEW, PANEL, ACCEPT_LAYOUT, "docs/customer-execution-v1-phase4.md", "scripts/check-customer-execution-v1-phase4.ts"]) {
    let text = "";
    try { text = readFileSync(join(root, f), "utf8"); } catch { check("S1", f + " exists", false); continue; }
    let scan = (f.startsWith("scripts/") ? text.replace(/const banned[^\n]*\n/, "") : text).split("VirtualSiliconEvidenceEntry").join("ExistingEntry");
    if (f.endsWith(".md")) scan = scan.split("\n").filter((l) => !boundaryLine.test(l)).join("\n");
    const hits = banned.filter(([re]) => re.test(scan)).map(([, n]) => n);
    check("S1", f + " has no banned terms", hits.length === 0, hits.join(","));
  }
  let changed: string[] = [];
  try { changed = git("diff", "--name-only", P4_BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
  const touched = changed.filter((p) => !LATER_PHASE_FILES.includes(p) && PROTECTED.some((pre) => p === pre || p.startsWith(pre)));
  check("S2", "no protected path changed (no API route, no server-side customer-execution module, no migration)", touched.length === 0, touched.join(", ") || "0");
  const outside = changed.filter((p) => !PHASE4_FILES.includes(p) && !PHASE4_EDITED.includes(p) && !LATER_PHASE_FILES.includes(p));
  check("S3", "only the declared Phase 4 files are added or changed", outside.length === 0, outside.join(", ") || String(changed.length) + " files");
  check("S4", "test data holds no key material", !/Bearer [A-Za-z0-9]|demo-test-tenant-key/.test(readFileSync(join(root, SAMPLES), "utf8")));

  const failed = results.filter((x) => !x.pass);
  for (const x of results) console.log((x.pass ? "PASS " : "FAIL ") + x.id + "  " + x.name + (x.detail ? "  [" + x.detail + "]" : ""));
  console.log("\ncheck-customer-execution-v1-phase4: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => { console.error("check-customer-execution-v1-phase4 crashed:", error instanceof Error ? error.stack ?? error.message : String(error)); process.exit(1); });
