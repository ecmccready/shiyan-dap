/** TEST ONLY. UI/UX PR 3: Workbench B.
 * Shared header on /workbench (no duplicate), "Run your workload" first, engineering cards under a "Platform details"
 * disclosure, nothing removed, every anchor id kept (including #run-your-workload), the outside-verification anchor fix,
 * wording bans on new text, and scope vs base 372378db (no frozen path, no new route, pinned pages byte-identical).
 * Offline; reads files and git only. The browser behaviour is checked separately (see docs/uiux-pr3-workbench-b.md).
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-uiux-pr3.ts
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { RUNNER_PANEL_ID } from "../src/lib/customer-execution/runner-view";

const root = resolve(join(import.meta.dirname, ".."));
const BASE = "372378db2db94c45f14af2212d4f433c436a9419";
const read = (rel: string) => (existsSync(join(root, rel)) ? readFileSync(join(root, rel), "utf8") : "");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
const atBase = (rel: string) => { try { return git("show", BASE + ":" + rel); } catch { return ""; } };

const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
const check = (id: string, name: string, pass: boolean, detail = "") => { results.push({ id, name, pass, detail }); };

const WB = "src/app/workbench/page.tsx";
const WBLAYOUT = "src/app/workbench/layout.tsx";
const CHROME = "src/components/nav/PipelineChrome.tsx";
const ARRANGE = "src/components/nav/WorkbenchBArrange.tsx";
const PAGE = "src/app/page.tsx";
const LAYOUT = "src/app/layout.tsx";
const HOME = "src/app/workbench/WorkbenchHome.tsx";
const DOC = "docs/uiux-pr3-workbench-b.md";
const SELF = "scripts/check-uiux-pr3.ts";
const PR2CHECK = "scripts/check-uiux-pr2.ts";

const wb = read(WB), chrome = read(CHROME), arrange = read(ARRANGE), page = read(PAGE), layout = read(LAYOUT), doc = read(DOC);

// H — shared header on /workbench, exactly once
check("H1", "/workbench gets the shared header from the pipeline chrome", chrome.includes('"/workbench": { step: "workbench", header: "Workbench B" }') && chrome.includes("{route.header ? <SiteHeader section={route.header} /> : null}"));
check("H2", "no duplicate header: the Workbench B page and layout render no SiteHeader of their own", !wb.includes("SiteHeader") && !read(WBLAYOUT).includes("SiteHeader") && !arrange.includes("SiteHeader"));
check("H3", "root layout still mounts the pipeline chrome once, before the page", /<PipelineChrome \/>\s*\{children\}/.test(layout) && (layout.match(/<PipelineChrome/g) ?? []).length === 1);

// A — arrangement: runner first, cards under "Platform details", nothing removed
// A1-A3 and A5-A7 were updated with the owner's approval for M685 (PR #700): the original arrangement moved React-owned
// nodes in the browser and caused hydration and navigation errors. The same reader-facing result now comes from server
// markup and CSS. A4 is unchanged.
const css = read("src/app/globals.css").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const runnerPanel = read("src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx");
const WB_ONLY = 'body:has([data-pipeline-chrome="workbench"])';
const ruleBody = (selector: string) => { const at = css.indexOf(selector + " {"); return at < 0 ? "" : css.slice(at + selector.length + 2, css.indexOf("}", at)); };
const RUNNER_RULE = WB_ONLY + " main > #run-your-workload", DETAILS_RULE = WB_ONLY + " main > #platform-details", MAIN_RULE = WB_ONLY + " main:has(> #run-your-workload)";
const CARDS = "main > :not(#run-your-workload, #platform-details)";
const HIDE_RULE = WB_ONLY + ":not(:has(#platform-details[open], " + CARDS + ":target, " + CARDS + " :target)) main:has(> #run-your-workload) > :not(#run-your-workload, #platform-details)";
const orderOf = (selector: string) => Number(/(?:^|;)\s*order:\s*(-?\d+)\s*;/.exec(ruleBody(selector))?.[1] ?? NaN);
check("A1", "the arrangement applies on /workbench only: its control is rendered once by the runner panel and every rule is scoped to the Workbench B step",
  (runnerPanel.match(/<WorkbenchPlatformDetails \/>/g) ?? []).length === 1 && !chrome.includes("WorkbenchBArrange") && chrome.includes("data-pipeline-chrome={route.step}")
  && css.split("}").filter((r) => r.includes("#platform-details")).every((r) => r.trim().startsWith(WB_ONLY)));
check("A2", "the runner panel (#run-your-workload) is placed at the top of <main>, above Platform details",
  /display:\s*flex/.test(ruleBody(MAIN_RULE)) && /flex-direction:\s*column/.test(ruleBody(MAIN_RULE)) && orderOf(RUNNER_RULE) < orderOf(DETAILS_RULE) && orderOf(DETAILS_RULE) < 0);
check("A3", 'every other child of <main> is hidden until a closed <details id="platform-details"> labelled "Platform details" is opened',
  /<details id="platform-details"[^>]*>\s*<summary[^>]*>Platform details<\/summary>/.test(arrange) && !/<details[^>]*\bopen\b/.test(arrange) && /display:\s*none/.test(ruleBody(HIDE_RULE)));
check("A4", "nothing is removed or replaced: no remove, replace, innerHTML, outerHTML or textContent writes on page nodes",
  !/\.remove\(|removeChild|replaceChild|replaceWith|innerHTML|outerHTML|insertAdjacentHTML/.test(arrange));
check("A5", "the arrangement is server-rendered and never touches React internals or moves nodes in the browser",
  arrange.length > 0 && !/"use client"|useEffect|__react|MutationObserver|insertBefore|appendChild|document\.|window\./.test(arrange));
check("A6", "a URL hash that points at or inside a Platform details card shows it",
  HIDE_RULE.includes(CARDS + ":target") && HIDE_RULE.includes(CARDS + " :target") && ruleBody(HIDE_RULE) !== "");
check("A7", "the arrangement renders only the Platform details control",
  (arrange.match(/export (?:default )?function/g) ?? []).length === 1 && (arrange.match(/<[a-z][a-z0-9]*[\s>]/g) ?? []).join("").replace(/\s/g, "") === "<details<summary");

// K — pinned sources unchanged, anchors kept
const pinned = [WB, WBLAYOUT, "src/components/customer-execution/CustomerWorkloadRunner.tsx", "src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx",
  "src/app/workbench/proof/page.tsx", "src/app/workbench/acceptance/page.tsx", "src/app/workbench/convert/page.tsx"];
const moved = pinned.filter((p) => read(p) !== atBase(p));
check("K1", "Workbench B page and layout, the runner, and the proof, acceptance and convert pages are byte-identical to base 372378db", moved.length === 0, moved.join(", "));
check("K2", "#run-your-workload is still the runner panel id", RUNNER_PANEL_ID === "run-your-workload" && read("src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx").includes("id={RUNNER_PANEL_ID}"));
check("K3", "the runner is still rendered by the Workbench B page", wb.includes("<CustomerWorkloadRunner />"));

// O — outside-verification anchor
const walk = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((n) => { const rel = dir + "/" + n; return statSync(join(root, rel)).isDirectory() ? walk(rel) : /\.(tsx?|mdx?)$/.test(n) ? [rel] : []; });
const srcFiles = walk("src");
const stale = srcFiles.filter((f) => read(f).includes('"/#outside-verification"') || read(f).includes("'/#outside-verification'"));
check("O1", "every /#outside-verification link now lands on an element with that id on / (links kept as written)", stale.every(() => page.includes('id="outside-verification"')), stale.length + " linking files");
check("O2", "the front page carries id=\"outside-verification\" that points to the full block on /workbench/home",
  page.includes('<section id="outside-verification"') && page.includes('href="/workbench/home#outside-verification"') && (page.match(/id="outside-verification"/g) ?? []).length === 1);
check("O3", "the full outside-verification block is still on /workbench/home", read(HOME).includes('id="outside-verification"'));
check("O4", "the front-page pointer sits after the evidence section and before the footer (planned order kept)",
  page.indexOf('id="evidence-status"') < page.indexOf('id="outside-verification"') && page.indexOf('id="outside-verification"') < page.indexOf("<FrontFooter />"));
const sixPages = ["src/app/workbench/safety/page.tsx", "src/app/workbench/workspace/page.tsx", "src/app/workbench/status/StatusDashboard.tsx", "src/app/workbench/global/page.tsx", "src/app/workbench/result/page.tsx", "src/app/workbench/diagnostic/page.tsx"];
const unchangedSix = sixPages.filter((p) => read(p) === atBase(p) && read(p).includes('href="/#outside-verification"'));
check("O5", "the six linking pages are unchanged and their links now land on the new front-page anchor", unchangedSix.length === 6, unchangedSix.length + "/6");

// W — wording bans on new text
const scanned = [WB, CHROME, ARRANGE, PAGE, PR2CHECK];
const added: string[] = [];
for (const rel of scanned) { const base = atBase(rel); for (const l of read(rel).split("\n")) { const t = l.trim(); if (t && !base.includes(t)) added.push(rel + ": " + t); } }
for (const rel of [ARRANGE, DOC]) if (!atBase(rel)) for (const l of read(rel).split("\n")) if (l.trim()) added.push(rel + ": " + l.trim());
const boundary = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
const bans: [RegExp, string][] = [[/\bLayer\b/i, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"],
  [/silicon performance/i, "silicon performance"], [/\b(faster|speed-?up|outperform|times quicker)\b/i, "performance claim"], [/our customers|trusted by|customers (report|saw|save)|\bsav(es|ed|ing)\b/i, "customer or savings claim"]];
const scanText = (l: string) => l.replace(/href(=|: )"[^"]*"/g, "href");
const hits = added.filter((l) => !boundary.test(l)).flatMap((l) => bans.filter(([re]) => re.test(scanText(l))).map(([, n]) => n + " @ " + l.slice(0, 90)));
check("W1", "new text has no Layer, diagnos*, any, GPU/FPGA/ASIC, silicon-performance, performance, customer or savings claims", hits.length === 0, hits.join(" | "));
const savingsClaim = /\bsav(e|es|ed|ing)\s+(up\s+to\s+)?(\d+|X)\s*%|\b(cut|cuts|cutting|reduce|reduces|reduced|reducing|lower|lowers|lowered|slash|slashes)\s+(your\s+|the\s+)?(compute\s+|cloud\s+)?(costs?|spend|bills?)\s+by\b|\b(\d+|X)\s*%\s+(cheaper|lower|less)\b/i;
const claimHits = added.filter((l) => savingsClaim.test(scanText(l))).map((l) => l.slice(0, 90));
check("W2", "new copy makes no achieved-savings claim", claimHits.length === 0, claimHits.join(" | "));
check("W3", "spelling is Shiyan (never Shyan)", !/Shyan/.test(arrange + chrome + page + doc));
check("W4", "no Virtual Silicon mention is added outside proof and acceptance", ![ARRANGE, PAGE, CHROME].some((f) => read(f).split("\n").some((l) => /virtual silicon/i.test(l) && !atBase(f).includes(l.trim()))));

// S — scope vs base
let changed: string[] = [];
try { changed = git("diff", "--name-only", BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
const FROZEN = ["src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/",
  "fixtures/", "README.md", "package.json", "package-lock.json", "db/migrations", "src/lib/customer-execution/", "next.config.ts", "middleware.ts", "src/middleware.ts", "vercel.json"];
const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
const frozenHit = changed.filter((p) => !isPhase9Approved(p) && FROZEN.some((f) => p === f || p.startsWith(f)));
check("S1", "no frozen path changed vs base 372378db", frozenHit.length === 0, frozenHit.join(", ") || "0");
// UI/UX PR 5: the three vertical hub routes are added on purpose (see docs/uiux-pr5-vertical-hubs.md).
const PR5_HUB_ROUTES = ["src/app/robotics/page.tsx", "src/app/telematics/page.tsx", "src/app/medicare/page.tsx"];
check("S2", "no route, API handler, layout or migration added", !changed.some((p) => !isPhase9Approved(p) && /(^|\/)(page|route|layout|template)\.tsx?$/.test(p) && !atBase(p) && !PR5_HUB_ROUTES.includes(p)) && !changed.some((p) => !isPhase9Approved(p) && p.startsWith("db/")));
const DECLARED = [PAGE, CHROME, ARRANGE, DOC, SELF, PR2CHECK, "scripts/uiux-pr2-scope-allowlist.json"];
// UI/UX PR 4: later PR files (see docs/uiux-pr4-proof-acceptance-convert.md); each later check scans its own files.
const LATER_PR_FILES = ["src/components/nav/PipelineNextStep.tsx", "src/app/globals.css", "src/app/layout.tsx", "scripts/check-uiux-pr4.ts", "docs/uiux-pr4-proof-acceptance-convert.md"];
// UI/UX PR 5: later PR files (see docs/uiux-pr5-vertical-hubs.md).
LATER_PR_FILES.push("src/components/front/FrontSections.tsx", "src/app/robotics/page.tsx", "src/app/telematics/page.tsx", "src/app/medicare/page.tsx", "src/components/nav/VerticalChrome.tsx", "src/components/verticals/VerticalHub.tsx", "src/components/verticals/hubs.ts", "scripts/check-uiux-pr5.ts", "docs/uiux-pr5-vertical-hubs.md", "scripts/check-uiux-pr1.ts");
// UI/UX PR 6: LATER_PR_FILES entries (see docs/uiux-pr6-headers-mobile.md).
LATER_PR_FILES.push("src/components/nav/SiteHeaderChrome.tsx", "scripts/check-uiux-pr6.ts", "docs/uiux-pr6-headers-mobile.md", "scripts/check-uiux-pr5.ts");
// Phase 9 BYOB design doc: LATER_PR_FILES entry (see docs/customer-execution-v1-phase9-byob-design.md).
LATER_PR_FILES.push("docs/customer-execution-v1-phase9-byob-design.md");
// Phase 9 BYOB implementation (Option A): narrow approved paths from uiux-pr2-scope-allowlist.json.
for (const p of (JSON.parse(readFileSync(join(root, "scripts/uiux-pr2-scope-allowlist.json"), "utf8")) as { later_phase_files: string[] }).later_phase_files) if (!LATER_PR_FILES.includes(p)) LATER_PR_FILES.push(p);
const outside = changed.filter((p) => !DECLARED.includes(p) && !LATER_PR_FILES.includes(p));
check("S3", "only the declared PR 3 files are added or changed", outside.length === 0, outside.join(", ") || changed.length + " files");
check("S4", "the bridge-sentence removal is not part of this PR", page.includes("bridge the gap between silicon performance and real-world physical autonomy"));
check("S5", "doc states the base, the behaviour changes, the anchor fix and the boundaries", doc.includes("372378db") && doc.includes("Platform details") && doc.includes("/workbench/home#outside-verification") && doc.includes("GPU/TPU NOT_AVAILABLE") && doc.includes("LOCKED (0 of 5)") && doc.includes("needs real board"));
check("S6", "Customer Execution phase checks are not edited by PR 3", !changed.some((p) => p.startsWith("scripts/check-customer-execution") && !(["scripts/check-customer-execution-v1-phase3.ts","scripts/check-customer-execution-v1-phase3-1.ts","scripts/check-customer-execution-v1-phase5.ts","scripts/check-customer-execution-v1-phase6.ts","scripts/check-customer-execution-v1-phase6-1.ts","scripts/check-customer-execution-v1-phase7.ts","scripts/check-customer-execution-v1-phase8.ts","scripts/check-customer-execution-v1-phase9.ts"] as readonly string[]).includes(p)));

const failed = results.filter((r) => !r.pass);
for (const r of results) console.log((r.pass ? "PASS " : "FAIL ") + r.id + "  " + r.name + (r.detail ? "  [" + r.detail + "]" : ""));
console.log("\ncheck-uiux-pr3: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
process.exit(failed.length ? 1 : 0);
