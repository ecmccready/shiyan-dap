/** TEST ONLY. UI/UX PR 2: Workspace A as a real page and the customer path strip.
 * Workspace A content and links, the strip (steps, order, current step, mounts), the route chrome on Workbench B, proof,
 * acceptance and convert (header, Virtual Silicon as added evidence only), the start-link and /emergence fixes, the hero
 * actions on mobile, wording bans on new text, and scope vs base db8c0f12 (no frozen path, no new route, pipeline pages untouched).
 * Offline; reads files and git only.
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-uiux-pr2.ts
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PIPELINE_LINKS } from "../src/lib/customer-execution/evidence-view";
import { RUNNER_PANEL_ID } from "../src/lib/customer-execution/runner-view";
import { CUSTOMER_PATH_STEPS } from "../src/components/nav/CustomerPathStrip";
import { CORE_METRIC, CORE_METRIC_DENOMINATOR, CORE_METRIC_NUMERATOR, CORE_METRIC_UNVERIFIED, CORE_PROBLEM, CORE_PROBLEM_LINE } from "../src/components/metric/CoreMetric";

const root = resolve(join(import.meta.dirname, ".."));
const BASE = "db8c0f128a40701c849822d0918d34212c01db47";
const read = (rel: string) => (existsSync(join(root, rel)) ? readFileSync(join(root, rel), "utf8") : "");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
const atBase = (rel: string) => { try { return git("show", BASE + ":" + rel); } catch { return ""; } };

const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
const check = (id: string, name: string, pass: boolean, detail = "") => { results.push({ id, name, pass, detail }); };

const WS = "src/app/workspace/page.tsx";
const STRIP = "src/components/nav/CustomerPathStrip.tsx";
const CHROME = "src/components/nav/PipelineChrome.tsx";
const LAYOUT = "src/app/layout.tsx";
const PAGE = "src/app/page.tsx";
const DOOR = "src/components/SemiconductorDoor.tsx";
const START = "src/app/workbench/start/page.tsx";
const EMERGENCE = "src/app/emergence/page.tsx";
const LATEST = "src/components/LatestVerified.tsx";
const DOC = "docs/uiux-pr2-workspace-a-path-strip.md";
const METRIC = "src/components/metric/CoreMetric.tsx";
const FRONT = "src/components/front/FrontSections.tsx";
const PROOFPAGE = "src/app/workbench/compute-proof/page.tsx";
const BOUNDARY = "src/components/capability/CustomerSavingsBoundary.tsx";
const SELF = "scripts/check-uiux-pr2.ts";
const ws = read(WS), strip = read(STRIP), chrome = read(CHROME), layout = read(LAYOUT), page = read(PAGE), door = read(DOOR), doc = read(DOC), metric = read(METRIC), front = read(FRONT);

// A — Workspace A
check("A1", "/workspace is a real server page (no client redirect), with metadata, the shared header and the strip on Workspace A",
  ws !== "" && !ws.includes('"use client"') && !/router\.replace|redirect\(/.test(ws) && ws.includes("export const metadata") && ws.includes("<SiteHeader") && ws.includes('<CustomerPathStrip current="workspace" />'));
check("A2", "Workspace A explains Declare (goal, workload, what counts as correct) and run history / reuse of verified experience",
  ws.includes('id="declare"') && ws.includes('id="history"') && ws.includes("Declare: the goal and the workload") && ws.includes("Run history and reuse of verified experience") && ws.includes("retained for possible reuse"));
check("A3", "Workspace A links into Workbench B, proof and pilot (and keeps /workspace/channel reachable)",
  ["/workbench#run-your-workload", "/workbench/proof", "/workbench/pilot", "/workbench/acceptance", "/workbench/convert", "/assess", "/workspace/channel"].every((h) => ws.includes('href="' + h + '"')));
check("A4", "Workspace A copy follows the framing and shows no figures (no fetch, no API, no numbers in copy)",
  ws.includes("turns a declared goal into a bounded run") && ws.includes("establishes a baseline, evaluates candidate") && ws.includes("remain hypotheses until demonstrated with external customers") &&
  ws.includes("This page shows no run figures") && !/fetch\(|\/api\//.test(ws) && !/>[^<{]*\d+\s*(%|x\b|ms\b|s\b)[^<]*</.test(ws));
check("A5", "Workspace A ends with the seven boundary lines", ws.includes("BOUNDARY_LINES.map") && ws.includes("data-boundary-strip"));

// B — the customer path strip
const expected = PIPELINE_LINKS.slice(0, 6).map((p) => p.label);
check("B1", "strip steps match the customer pipeline (Commercial Entry → … → Paid conversion), then back to Workspace A",
  JSON.stringify(CUSTOMER_PATH_STEPS.map((s) => s.label)) === JSON.stringify(expected) &&
  CUSTOMER_PATH_STEPS.every((s, i) => s.href.split("#")[0] === PIPELINE_LINKS[i]!.href) && strip.includes("back to Workspace A") && strip.includes('href="/workspace" data-step="back"'));
check("B2", "strip highlights the current step (aria-current=step) and is presentational only", strip.includes('aria-current={active ? "step" : undefined}') && !/use client|useState|useEffect|fetch\(/.test(strip));
check("B3", "strip is on the front page path section beside the journey (nothing replaced)", /<section id="customer-path"[\s\S]*<CustomerPathStrip current="entry" \/>\s*<CustomerPath \/>\s*<ComputeJourney \/>/.test(page));
check("B4", "root layout mounts the pipeline chrome once, before the page", /<PipelineChrome \/>\s*\{children\}/.test(layout) && (layout.match(/<PipelineChrome/g) ?? []).length === 1);
const routes = [["/workbench", "workbench"], ["/workbench/proof", "proof"], ["/workbench/acceptance", "acceptance"], ["/workbench/convert", "convert"]] as const;
check("B5", "chrome shows the strip on /workbench, proof, acceptance and convert, on exact paths only", routes.every(([p, s]) => chrome.includes('"' + p + '": { step: "' + s + '"')) && chrome.includes("const route = ROUTES[pathname];") && chrome.includes("if (!route) return null;"));
// UI/UX PR 3 adds the shared header to /workbench (see docs/uiux-pr3-workbench-b.md), so B6 accepts both route-table forms.
check("B6", "proof, acceptance and convert get the shared header; /workbench did not in PR 2 (PR 3 adds it)",
  chrome.includes('"/workbench/proof": { step: "proof", header: "Proof"') && chrome.includes('"/workbench/acceptance": { step: "acceptance", header: "Acceptance"') &&
  chrome.includes('"/workbench/convert": { step: "convert", header: "Paid conversion"') && (chrome.includes('"/workbench": { step: "workbench" }') || chrome.includes('"/workbench": { step: "workbench", header: "Workbench B" }')));
check("B7", "Virtual Silicon appears only as an added-evidence note on proof and acceptance",
  chrome.includes('header: "Proof", addedEvidence: true') && chrome.includes('header: "Acceptance", addedEvidence: true') && !/convert[^\n]*addedEvidence/.test(chrome) &&
  chrome.includes("only as added evidence") && chrome.includes("SIMULATION_ONLY"));

// M — the core metric (owner, 2026-12-16): Verified useful outcomes / Total compute cost; definition only, never a value
check("M1", "core metric is named exactly: Verified useful outcomes / Total compute cost", CORE_METRIC === "Verified useful outcomes / Total compute cost");
check("M2", "numerator = verified runs (hash chain VERIFIED, exact outputs checked); denominator = metered CPU time at the configured rate as in the usage statement",
  CORE_METRIC_NUMERATOR.includes("hash chain is VERIFIED") && CORE_METRIC_NUMERATOR.includes("exact outputs were checked") &&
  CORE_METRIC_DENOMINATOR.includes("metered CPU time at the configured rate") && CORE_METRIC_DENOMINATOR.includes("usage statement"));
check("M3", "unverified runs add cost but never count as outcomes", CORE_METRIC_UNVERIFIED.includes("add to the cost but never count as outcomes") && metric.includes("Unverified runs add cost, never outcomes"));
check("M4", "the metric component shows no values: no digits in copy, no fetch, no API, no hooks",
  !/fetch\(|\/api\/|useState|useEffect|"use client"/.test(metric) && !/\d/.test([CORE_METRIC, CORE_METRIC_NUMERATOR, CORE_METRIC_DENOMINATOR, CORE_METRIC_UNVERIFIED].join(" ")) && metric.includes("No value is shown here"));
check("M5", "the metric is on the front page live-proof section, on Workspace A, and on proof (only)",
  /export function LiveCpuProof\(\)[\s\S]*?<CoreMetric \/>[\s\S]*?export function DeclareAssetsProof/.test(front) && ws.includes("<CoreMetric />") &&
  chrome.includes('"/workbench/proof": { step: "proof", header: "Proof", addedEvidence: true, coreMetric: true }') && (chrome.match(/coreMetric: true/g) ?? []).length === 1 &&
  chrome.includes("{route.coreMetric ? <CoreMetric compact /> : null}"));

check("M6", "the metric block leads with the problem statement (compute cost) and frames it as the problem and its measure, not a result",
  CORE_PROBLEM === "The problem: compute cost." && CORE_PROBLEM_LINE.includes("compute cost problem") && CORE_PROBLEM_LINE.includes("not a result") && CORE_PROBLEM_LINE.includes("savings remain hypotheses") &&
  metric.indexOf("{CORE_PROBLEM}") > 0 && metric.indexOf("{CORE_PROBLEM}") < metric.indexOf("Our measure: ") && metric.includes("Verified useful outcomes ÷ Total compute cost") && !/\d/.test(CORE_PROBLEM_LINE));

// X — /workbench/compute-proof section links (owner report): the anchors exist on the target page, and the page no longer fails as a whole
const proofPage = read(PROOFPAGE), boundaryFile = read(BOUNDARY);
const ANCHORS: [string, string, string][] = [
  ["multiscale-aethel-compute", "src/components/capability/MultiscaleComputeHierarchy.tsx", "<MultiscaleComputeHierarchy />"],
  ["adaptive-compute-v03", "src/components/AdaptiveComputeV03Proof.tsx", "<AdaptiveComputeV03Proof />"],
  ["tetrahedral-cluster-l2", "src/components/capability/TetrahedralClusterSection.tsx", "<TetrahedralClusterSection />"],
  ["tetrahedral-cluster-l3", "src/components/capability/TetrahedralLevel3Section.tsx", "<TetrahedralLevel3Section />"],
  ["adaptive-compute", "src/components/AdaptiveComputeProof.tsx", "<AdaptiveComputeProof />"],
];
for (const [id, file, tag] of ANCHORS) {
  const f = read(file);
  check("X-" + id, "/workbench/compute-proof#" + id + ": the section with id=\"" + id + "\" is mounted on /workbench/compute-proof", proofPage.includes(tag) && new RegExp("id=\"" + id + "\"").test(f) && (f.match(new RegExp("id=\"" + id + "\"", "g")) ?? []).length === 1);
}
const win = read("src/components/capability/VerifiedComputeWin.tsx");
check("X6", "the reported links still point at those anchors on /workbench/compute-proof",
  ["multiscale-aethel-compute", "adaptive-compute-v03", "tetrahedral-cluster-l2", "tetrahedral-cluster-l3"].every((id) => win.includes('href="/workbench/compute-proof#' + id + '"')) &&
  read("src/components/AdaptiveComputeV03Proof.tsx").includes('href="/workbench/compute-proof#adaptive-compute-v03"') && read("src/components/AdaptiveComputeProof.tsx").includes('href="/workbench/compute-proof#adaptive-compute"'));
check("X7", "the customer savings table (read from fixtures at request time) is wrapped so a failed read stays local; the rest of the page renders on the server",
  /<CustomerSavingsBoundary>\s*<CustomerSavingsSection \/>\s*<\/CustomerSavingsBoundary>/.test(proofPage) && proofPage.includes('export const dynamic = "force-dynamic"') &&
  !boundaryFile.includes('"use client"') && /try \{\s*buildCustomerSavings\(\);\s*\} catch \{\s*return <Unavailable \/>;/.test(boundaryFile) && boundaryFile.includes('id="customer-savings"') &&
  boundaryFile.includes('href="/workbench/virtual-silicon#customer-savings"') && read("src/app/workbench/virtual-silicon/page.tsx").includes("<CustomerSavingsSection />") &&
  !read("src/app/workbench/virtual-silicon/page.tsx").includes("force-dynamic"));

// C — pipeline pages untouched; link fixes
const untouched = ["src/app/workbench/page.tsx", "src/app/workbench/layout.tsx", "src/app/workbench/proof/page.tsx", "src/app/workbench/acceptance/page.tsx", "src/app/workbench/acceptance/layout.tsx",
  "src/app/workbench/convert/page.tsx", "src/app/workbench/convert/layout.tsx", "src/components/customer-execution/CustomerWorkloadRunner.tsx", "src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx"];
const changedPipeline = untouched.filter((p) => read(p) !== atBase(p));
check("C1", "Workbench B, proof, acceptance and convert pages and layouts, and the runner, are byte-identical to base", changedPipeline.length === 0, changedPipeline.join(", "));
check("C2", "/workbench/start points at an anchor that exists (the runner panel on /workbench)",
  read(START).includes('redirect("/workbench#' + RUNNER_PANEL_ID + '")') && read("src/app/workbench/page.tsx").includes("<CustomerWorkloadRunner />") && read("src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx").includes("id={RUNNER_PANEL_ID}"));
let deadGuided = "";
try { deadGuided = git("grep", "-n", "-e", "/workbench#guided-run", "--", "src"); } catch { deadGuided = ""; }
check("C3", "no link to the missing /workbench#guided-run anchor remains (the real one is /workbench/home#guided-run)", deadGuided.trim() === "", deadGuided.trim());
const em = read(EMERGENCE).match(/redirect\("([^"]+)"\)/)?.[1] ?? "";
check("C4", "/emergence redirects to an existing page", em !== "" && existsSync(join(root, "src/app" + (em === "/" ? "" : em) + "/page.tsx")), em);
check("C5", "hero actions stack on mobile and sit in a row from sm up", door.includes('className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center" data-hero-actions'));

// L — links in the new files resolve
const hrefs = new Set<string>();
for (const t of [ws, strip]) for (const m of t.matchAll(/href(?:=|: )"(\/[^"]*)"/g)) hrefs.add(m[1]!);
const missing = [...hrefs].filter((h) => { const p = h.split("#")[0]!.split("?")[0]!; return !existsSync(join(root, p === "/" ? PAGE : "src/app" + p + "/page.tsx")); });
check("L1", "Workspace A and strip links resolve to existing pages (" + hrefs.size + ")", missing.length === 0, missing.join(", "));

// W — wording bans on new text (lines not present in the base versions)
const scanned = [WS, STRIP, CHROME, LAYOUT, PAGE, DOOR, START, EMERGENCE, LATEST, METRIC, FRONT, PROOFPAGE, BOUNDARY];
const added: string[] = [];
for (const rel of scanned) { const base = atBase(rel); for (const l of read(rel).split("\n")) { const t = l.trim(); if (t && !base.includes(t)) added.push(rel + ": " + t); } }
const boundary = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
const bans: [RegExp, string][] = [[/\bLayer\b/i, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"],
  [/silicon performance/i, "silicon performance"], [/\b(faster|speed-?up|outperform|times quicker)\b/i, "performance claim"], [/our customers|trusted by|customers (report|saw|save)|\bsav(es|ed|ing)\b/i, "customer or savings claim"]];
const scanText = (l: string) => l.replace(/href(=|: )"[^"]*"/g, "href");
const hits = added.filter((l) => !boundary.test(l) && !l.includes("Commercial outcomes, including savings")).flatMap((l) => bans.filter(([re]) => re.test(scanText(l))).map(([, n]) => n + " @ " + l.slice(0, 90)));
check("W1", "new text has no Layer, diagnos*, any, GPU/FPGA/ASIC, silicon-performance, performance, customer or savings claims", hits.length === 0, hits.join(" | "));
const savingsClaim = /\bsav(e|es|ed|ing)\s+(up\s+to\s+)?(\d+|X)\s*%|\b(cut|cuts|cutting|reduce|reduces|reduced|reducing|lower|lowers|lowered|slash|slashes)\s+(your\s+|the\s+)?(compute\s+|cloud\s+)?(costs?|spend|bills?)\s+by\b|\b(\d+|X)\s*%\s+(cheaper|less|lower|savings?|off)\b|\b(\d+|X)x\s+(cheaper|lower cost)/i;
const claimHits = added.filter((l) => savingsClaim.test(scanText(l))).map((l) => l.slice(0, 90));
check("W3", "new copy makes no achieved-savings claim (no \"save X%\", \"cut costs by\", \"N% cheaper\" style wording)", claimHits.length === 0, claimHits.join(" | "));
check("W2", "spelling is Shiyan (never Shyan)", !/Shyan/.test(ws + strip + chrome + doc));

// S — scope vs base
let changed: string[] = [];
try { changed = git("diff", "--name-only", BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
const FROZEN = ["src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/",
  "fixtures/", "README.md", "package.json", "package-lock.json", "tsconfig.tsbuildinfo", "db/migrations", "src/lib/customer-execution/", "next.config.ts", "middleware.ts", "src/middleware.ts", "vercel.json"];
const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
const frozenHit = changed.filter((p) => !isPhase9Approved(p) && FROZEN.some((f) => p === f || p.startsWith(f)));
check("S1", "no frozen path changed vs base db8c0f12 (next.config.ts included)", frozenHit.length === 0, frozenHit.join(", ") || "0");
// UI/UX PR 5: the three vertical hub routes are added on purpose (see docs/uiux-pr5-vertical-hubs.md).
const PR5_HUB_ROUTES = ["src/app/robotics/page.tsx", "src/app/telematics/page.tsx", "src/app/medicare/page.tsx"];
check("S2", "no route, API handler, layout or migration added", !changed.some((p) => !isPhase9Approved(p) && /(^|\/)(page|route|layout|template)\.tsx?$/.test(p) && !atBase(p) && !PR5_HUB_ROUTES.includes(p)) && !changed.some((p) => !isPhase9Approved(p) && p.startsWith("db/")));
const DECLARED = [WS, STRIP, CHROME, LAYOUT, PAGE, DOOR, START, EMERGENCE, LATEST, METRIC, FRONT, PROOFPAGE, BOUNDARY, DOC, SELF, "scripts/check-uiux-pr1.ts", "scripts/uiux-pr2-scope-allowlist.json", "scripts/check-virtual-silicon-v1.3.ts", "scripts/check-virtual-silicon-v1.3a.ts",
  "scripts/check-customer-execution-v1.ts", "scripts/check-customer-execution-v1-phase2.ts", "scripts/check-customer-execution-v1-phase3.ts",
  "scripts/check-customer-execution-v1-phase3-1.ts", "scripts/check-customer-execution-v1-phase4.ts", "scripts/check-customer-execution-v1-phase5.ts", "scripts/check-customer-execution-v1-phase6.ts",
  "scripts/check-customer-execution-v1-phase6-1.ts", "scripts/check-customer-execution-v1-phase7.ts", "scripts/check-customer-execution-v1-phase8.ts"];
// UI/UX PR 3: later PR files (see docs/uiux-pr3-workbench-b.md); each later check scans its own files.
const LATER_PR_FILES = ["src/components/nav/WorkbenchBArrange.tsx", "scripts/check-uiux-pr3.ts", "docs/uiux-pr3-workbench-b.md"];
// UI/UX PR 4: later PR files (see docs/uiux-pr4-proof-acceptance-convert.md).
LATER_PR_FILES.push("src/components/nav/PipelineNextStep.tsx", "src/app/globals.css", "scripts/check-uiux-pr4.ts", "docs/uiux-pr4-proof-acceptance-convert.md");
// UI/UX PR 5: later PR files (see docs/uiux-pr5-vertical-hubs.md).
LATER_PR_FILES.push("src/app/robotics/page.tsx", "src/app/telematics/page.tsx", "src/app/medicare/page.tsx", "src/components/nav/VerticalChrome.tsx", "src/components/verticals/VerticalHub.tsx", "src/components/verticals/hubs.ts", "scripts/check-uiux-pr5.ts", "docs/uiux-pr5-vertical-hubs.md");
// UI/UX PR 6: LATER_PR_FILES entries (see docs/uiux-pr6-headers-mobile.md).
LATER_PR_FILES.push("src/components/nav/SiteHeaderChrome.tsx", "scripts/check-uiux-pr6.ts", "docs/uiux-pr6-headers-mobile.md", "scripts/check-uiux-pr5.ts");
// Phase 9 BYOB design doc: LATER_PR_FILES entry (see docs/customer-execution-v1-phase9-byob-design.md).
LATER_PR_FILES.push("docs/customer-execution-v1-phase9-byob-design.md");
// Phase 9 BYOB implementation (Option A): narrow approved paths from uiux-pr2-scope-allowlist.json.
for (const p of (JSON.parse(readFileSync(join(root, "scripts/uiux-pr2-scope-allowlist.json"), "utf8")) as { later_phase_files: string[] }).later_phase_files) if (!LATER_PR_FILES.includes(p)) LATER_PR_FILES.push(p);
const outside = changed.filter((p) => !DECLARED.includes(p) && !LATER_PR_FILES.includes(p));
check("S3", "only the declared PR 2 files are added or changed", outside.length === 0, outside.join(", ") || changed.length + " files");
check("S4", "the bridge-sentence removal is not part of this PR", page.includes("bridge the gap between silicon performance and real-world physical autonomy"));
check("S5", "doc states the base, the behaviour changes and the boundaries", doc.includes("db8c0f12") && doc.includes("PipelineChrome") && doc.includes("Verified useful outcomes / Total compute cost") && doc.includes("/workbench#run-your-workload") && doc.includes("GPU/TPU NOT_AVAILABLE") && doc.includes("LOCKED (0 of 5)") && doc.includes("needs real board"));

const failed = results.filter((r) => !r.pass);
for (const r of results) console.log((r.pass ? "PASS " : "FAIL ") + r.id + "  " + r.name + (r.detail ? "  [" + r.detail + "]" : ""));
console.log("\ncheck-uiux-pr2: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
process.exit(failed.length ? 1 : 0);
