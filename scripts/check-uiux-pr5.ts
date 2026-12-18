/** TEST ONLY. UI/UX PR 5: vertical hubs and the light-mode fix.
 * Physical AI / Robotics, Telematics / Governance and Medicare intelligence each get a hub route (/robotics,
 * /telematics, /medicare) with the shared header, dark styling and links to their existing pages, which come from the
 * Verticals menu (DOMAIN_GROUPS). Existing vertical pages get a back-to-hub link through the root-layout chrome, and the
 * shared header only where they render none of their own. The front page, the pipeline pages and the hubs render dark
 * whatever the visitor's colour scheme. Compute / Silicon keeps the front page. Scope vs base 425cb8c5: no frozen path,
 * only the three hub routes added, every existing page kept and the vertical and pipeline pages byte-identical.
 * Offline; reads files and git only. The browser behaviour is checked separately (see docs/uiux-pr5-vertical-hubs.md).
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-uiux-pr5.ts
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { HUBS, hubForPath } from "../src/components/verticals/hubs";
import { DOMAIN_GROUPS } from "../src/lib/domains/groups";

const root = resolve(join(import.meta.dirname, ".."));
const BASE = "425cb8c51b07b754afa21f739517cf69383304b0";
const read = (rel: string) => (existsSync(join(root, rel)) ? readFileSync(join(root, rel), "utf8") : "");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
const atBase = (rel: string) => { try { return git("show", BASE + ":" + rel); } catch { return ""; } };

const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
const check = (id: string, name: string, pass: boolean, detail = "") => { results.push({ id, name, pass, detail }); };

const HUBS_TS = "src/components/verticals/hubs.ts";
const HUB = "src/components/verticals/VerticalHub.tsx";
const VCHROME = "src/components/nav/VerticalChrome.tsx";
const LAYOUT = "src/app/layout.tsx";
const CSS = "src/app/globals.css";
const FRONT = "src/components/front/FrontSections.tsx";
const PAGE = "src/app/page.tsx";
const DOC = "docs/uiux-pr5-vertical-hubs.md";
const SELF = "scripts/check-uiux-pr5.ts";
const ROUTES = { robotics: "src/app/robotics/page.tsx", telematics: "src/app/telematics/page.tsx", medicare: "src/app/medicare/page.tsx" } as const;
const hubsTs = read(HUBS_TS), hub = read(HUB), vchrome = read(VCHROME), layout = read(LAYOUT), css = read(CSS), front = read(FRONT), doc = read(DOC);
const pageFile = (href: string) => "src/app" + (href.split("?")[0]!.split("#")[0] === "/" ? "" : href.split("?")[0]!.split("#")[0]) + "/page.tsx";

// H — hub routes, shared header, dark styling
check("H1", "three hub routes exist and each renders its own hub",
  (Object.entries(ROUTES) as [string, string][]).every(([k, p]) => read(p).includes('<VerticalHub hub={hubFor("' + k + '")} />')) && HUBS.map((h) => h.key + ">" + h.href).join(",") === "robotics>/robotics,telematics>/telematics,medicare>/medicare");
check("H2", "each hub has the shared header with its vertical named", hub.includes("<SiteHeader section={hub.title} />") && (hub.match(/<SiteHeader/g) ?? []).length === 1);
check("H3", "each hub is dark (black page, white text) and carries the hub marker", hub.includes('data-vertical-hub={hub.key}') && /min-h-screen bg-black text-white/.test(hub));
check("H4", "each hub links the other hubs and back to Compute / Silicon on the front page", hub.includes("data-vertical-hub-nav") && hub.includes("HUBS.map") && hub.includes('href="/"') && hub.includes("Compute / Silicon"));
check("H5", "each hub ends with the boundary strip", hub.includes("BOUNDARY_LINES") && hub.includes("data-boundary-strip"));

// L — links to the existing pages, from the Verticals menu
const groupHrefs = (label: string) => (DOMAIN_GROUPS.find((g) => g.label === label)?.items ?? []).map((i) => i.href);
// The three verticals the hubs cover (Compute / Silicon owns the front page; the platform workload pages are not a vertical).
const verticalGroups = DOMAIN_GROUPS.filter((g) => ["Physical AI / Robotics", "Telematics / Governance", "Global Health Evidence", "Medicare intelligence"].includes(g.label));
const hubLinks = HUBS.flatMap((h) => h.sections.flatMap((s) => s.links.map((l) => l.href)));
check("L1", "each hub section lists exactly its Verticals-menu group, in the same order",
  HUBS.every((h) => h.sections.every((s) => JSON.stringify(s.links.map((l) => l.href)) === JSON.stringify(groupHrefs(s.group)) && s.links.length > 0)));
const uncovered = verticalGroups.flatMap((g) => g.items.map((i) => i.href)).filter((h) => !hubLinks.includes(h));
check("L2", "every page of the three verticals in the Verticals menu is reachable from its hub", verticalGroups.length === 4 && uncovered.length === 0, uncovered.join(", "));
const missingPages = hubLinks.filter((h) => !existsSync(join(root, pageFile(h))));
check("L3", "every hub link points at an existing page", missingPages.length === 0, missingPages.join(", "));
check("L4", "Compute / Silicon has no hub and keeps the front page", !HUBS.some((h) => h.sections.some((s) => s.group === "Compute / Silicon")) && read(PAGE) === atBase(PAGE));

// C — vertical chrome on the existing pages
check("C1", "root layout mounts the vertical chrome once, before the pipeline chrome and the page",
  /<VerticalChrome \/>\s*<PipelineChrome \/>\s*\{children\}/.test(layout) && (layout.match(/<VerticalChrome/g) ?? []).length === 1);
const own: string[] = [], wrong: string[] = [];
for (const h of HUBS) for (const s of h.sections) for (const l of s.links) {
  const path = l.href.split("?")[0]!;
  const m = hubForPath(path);
  if (path === "/workbench/proof") { if (m) wrong.push(path + " (pipeline page)"); continue; }
  const src = read(pageFile(path));
  const hasHeader = /<SiteHeader\b/.test(src);
  if (!m || m.hub.key !== h.key) wrong.push(path + " (hub)");
  else if (m.ownHeader !== hasHeader) wrong.push(path + " (header " + (hasHeader ? "on page" : "missing") + ")");
  if (hasHeader) own.push(path);
}
check("C2", "each vertical page maps to its hub, and gets the shared header exactly when it renders none of its own (no duplicate header)", wrong.length === 0, wrong.join(", ") || own.length + " pages with their own header");
check("C3", "the vertical chrome links back to the hub and stays off non-vertical pages",
  vchrome.includes("href={hub.href}") && vchrome.includes("if (!match) return null;") && hubForPath("/") === null && hubForPath("/workspace") === null && hubForPath("/workbench") === null && hubForPath("/workbench/proof") === null);

// F — front page links
const keptFront = ["/workbench/robotics", "/workbench/robotics/benchmark", "/workbench/status", "/workbench/medicare"].filter((h) => atBase(FRONT).includes('"' + h + '"'));
check("F1", "the front page vertical cards link the three hubs", ["/robotics", "/telematics", "/medicare"].every((h) => front.includes('href: "' + h + '"')));
check("F2", "the front page keeps every link it had", keptFront.every((h) => front.includes('"' + h + '"')) && (atBase(FRONT).match(/href(: |=)"[^"]+"/g) ?? []).every((h) => front.includes(h)));
check("F3", "the verticals stay links on the front page, never page headlines", !/<h1[^>]*>[^<]*(Robotics|Telematics|Medicare)/.test(front + read(PAGE)));

// D — light-mode fix
const baseCss = atBase(CSS), newCss = css.slice(baseCss.length);
check("D1", "the earlier stylesheet rules are kept (append only)", css.startsWith(baseCss));
check("D2", "the front page, the pipeline pages and the hubs keep a dark page background and text under a light colour scheme",
  ["data-front-stages", "data-workspace-a", "data-pipeline-chrome", "data-vertical-hub"].every((m) => newCss.includes(":root:has(body [" + m + "])")) && newCss.includes("--background: #000000;") && newCss.includes("--foreground: #ffffff;") && newCss.includes("color-scheme: dark;"));
check("D3", "the fix is scoped by markers (no global light-mode override) and hides nothing",
  !/prefers-color-scheme/.test(newCss) && !/^\s*:root\s*\{/m.test(newCss) && !/display:\s*none|visibility:|opacity:\s*0|content:/.test(newCss));
check("D4", "the markers are on the pages they scope", read("src/components/front/FrontSections.tsx").includes("data-front-stages") || read(PAGE).includes("data-front-stages"));

// K — pinned sources unchanged, nothing removed
const verticalPages = hubLinks.map(pageFile);
const pinned = [...new Set([...verticalPages, PAGE, "src/app/workbench/page.tsx", "src/app/workbench/layout.tsx", "src/app/workspace/page.tsx", "src/app/workbench/acceptance/page.tsx", "src/app/workbench/convert/page.tsx",
  "src/components/nav/CustomerPathStrip.tsx", "src/components/nav/PipelineChrome.tsx", "src/components/nav/PipelineNextStep.tsx", "src/components/nav/WorkbenchBArrange.tsx",
  "src/components/SiteHeader.tsx", "src/lib/domains/groups.ts"])];
const moved = pinned.filter((p) => read(p) !== atBase(p));
check("K1", "the vertical pages, the pipeline pages and chrome, the shared header and the Verticals menu are byte-identical to base 425cb8c5", moved.length === 0, moved.join(", ") || pinned.length + " files");
let basePages: string[] = [];
try { basePages = git("ls-tree", "-r", "--name-only", BASE, "src/app").split("\n").filter((p) => /(^|\/)(page|route|layout)\.tsx?$/.test(p)); } catch { basePages = []; }
const gone = basePages.filter((p) => !existsSync(join(root, p)));
check("K2", "every existing page, layout and route handler is kept", basePages.length > 100 && gone.length === 0, gone.join(", ") || basePages.length + " files");

// W — wording bans on new text
const added: string[] = [];
for (const rel of [LAYOUT, CSS, FRONT]) { const base = atBase(rel); for (const l of read(rel).split("\n")) { const t = l.trim(); if (t && !base.includes(t)) added.push(rel + ": " + t); } }
for (const rel of [HUBS_TS, HUB, VCHROME, DOC, ...Object.values(ROUTES)]) for (const l of read(rel).split("\n")) if (l.trim()) added.push(rel + ": " + l.trim());
const boundary = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
const bans: [RegExp, string][] = [[/\bLayer\b/i, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"],
  [/silicon performance/i, "silicon performance"], [/\b(faster|speed-?up|outperform|times quicker)\b/i, "performance claim"], [/our customers|trusted by|customers (report|saw|save)|\bsav(es|ed|ing)\b/i, "customer or savings claim"]];
const scanText = (l: string) => l.replace(/href(=|: )"[^"]*"/g, "href");
const hits = added.filter((l) => !boundary.test(l)).flatMap((l) => bans.filter(([re]) => re.test(scanText(l))).map(([, n]) => n + " @ " + l.slice(0, 90)));
check("W1", "new text has no Layer, diagnos*, any, GPU/FPGA/ASIC, silicon-performance, performance, customer or savings claims", hits.length === 0, hits.join(" | "));
const savingsClaim = /\bsav(e|es|ed|ing)\s+(up\s+to\s+)?(\d+|X)\s*%|\b(cut|cuts|cutting|reduce|reduces|reduced|reducing|lower|lowers|lowered|slash|slashes)\s+(your\s+|the\s+)?(compute\s+|cloud\s+)?(costs?|spend|bills?)\s+by\b|\b(\d+|X)\s*%\s+(cheaper|lower|less)\b/i;
const claimHits = added.filter((l) => savingsClaim.test(scanText(l))).map((l) => l.slice(0, 90));
check("W2", "new copy makes no achieved-savings claim", claimHits.length === 0, claimHits.join(" | "));
check("W3", "spelling is Shiyan (never Shyan)", !/Shyan/.test(hubsTs + hub + vchrome + css + doc + front));
check("W4", "the verticals keep their status lines (synthetic robotics, Level 4 linked not modified, public-data Medicare, no PHI)",
  hubsTs.includes("Status: synthetic") && hubsTs.includes("Real robot control remains outside the engine.") && hubsTs.includes("linked, not modified") && hubsTs.includes("public-data fixture") && hubsTs.includes("No PHI. No clinical claims."));
check("W5", "Virtual Silicon is not mentioned on the hubs or the vertical chrome", !/virtual silicon/i.test(hubsTs + hub + vchrome));

// S — scope vs base
let changed: string[] = [];
try { changed = git("diff", "--name-only", BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
const FROZEN = ["src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/",
  "fixtures/", "README.md", "package.json", "package-lock.json", "db/migrations", "src/lib/customer-execution/", "next.config.ts", "middleware.ts", "src/middleware.ts", "vercel.json"];
const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
const frozenHit = changed.filter((p) => !isPhase9Approved(p) && FROZEN.some((f) => p === f || p.startsWith(f)));
check("S1", "no frozen path changed vs base 425cb8c5", frozenHit.length === 0, frozenHit.join(", ") || "0");
const newRoutes = changed.filter((p) => !isPhase9Approved(p) && /(^|\/)(page|route|layout|template)\.tsx?$/.test(p) && !atBase(p));
check("S2", "the only routes added are the three hub pages; no API handler, layout or migration added",
  JSON.stringify([...newRoutes].sort()) === JSON.stringify(Object.values(ROUTES).sort()) && !changed.some((p) => !isPhase9Approved(p) && (p.startsWith("db/") || p.startsWith("src/app/api/"))), newRoutes.join(", "));
const DECLARED = [...Object.values(ROUTES), HUBS_TS, HUB, VCHROME, LAYOUT, CSS, FRONT, DOC, SELF, "scripts/uiux-pr2-scope-allowlist.json",
  "scripts/check-uiux-pr1.ts", "scripts/check-uiux-pr2.ts", "scripts/check-uiux-pr3.ts", "scripts/check-uiux-pr4.ts"];
// UI/UX PR 6: LATER_PR_FILES entries (see docs/uiux-pr6-headers-mobile.md); each later check scans its own files.
const LATER_PR_FILES = ["src/components/nav/SiteHeaderChrome.tsx", "scripts/check-uiux-pr6.ts", "docs/uiux-pr6-headers-mobile.md"];
// Phase 9 BYOB design doc: LATER_PR_FILES entry (see docs/customer-execution-v1-phase9-byob-design.md).
LATER_PR_FILES.push("docs/customer-execution-v1-phase9-byob-design.md");
// Phase 9 BYOB implementation (Option A): narrow approved paths from uiux-pr2-scope-allowlist.json.
for (const p of (JSON.parse(readFileSync(join(root, "scripts/uiux-pr2-scope-allowlist.json"), "utf8")) as { later_phase_files: string[] }).later_phase_files) if (!LATER_PR_FILES.includes(p)) LATER_PR_FILES.push(p);
const outside = changed.filter((p) => !DECLARED.includes(p) && !LATER_PR_FILES.includes(p));
check("S3", "only the declared PR 5 files are added or changed", outside.length === 0, outside.join(", ") || changed.length + " files");
check("S4", "Customer Execution phase checks are not edited by PR 5", !changed.some((p) => p.startsWith("scripts/check-customer-execution") && !(["scripts/check-customer-execution-v1-phase3.ts","scripts/check-customer-execution-v1-phase3-1.ts","scripts/check-customer-execution-v1-phase5.ts","scripts/check-customer-execution-v1-phase6.ts","scripts/check-customer-execution-v1-phase6-1.ts","scripts/check-customer-execution-v1-phase7.ts","scripts/check-customer-execution-v1-phase8.ts","scripts/check-customer-execution-v1-phase9.ts"] as readonly string[]).includes(p)));
const earlier = ["scripts/check-uiux-pr1.ts", "scripts/check-uiux-pr2.ts", "scripts/check-uiux-pr3.ts", "scripts/check-uiux-pr4.ts"].flatMap((rel) => {
  const base = atBase(rel).split("\n");
  return read(rel).split("\n").filter((l) => l.trim() && !base.includes(l)).map((l) => rel + ": " + l.trim());
});
check("S5", "earlier uiux checks change only to accept the PR 5 files", earlier.every((l) => /PR5_HUB_ROUTES|UI\/UX PR 5|LATER_PR_FILES|isPhase9Approved|Phase 9|check-customer-execution-v1-phase9/.test(l)), earlier.filter((l) => !/PR5_HUB_ROUTES|UI\/UX PR 5|LATER_PR_FILES|isPhase9Approved|Phase 9|check-customer-execution-v1-phase9/.test(l)).join(" | "));
check("S6", "doc states the base, the hubs, the light-mode fix and the boundaries",
  doc.includes("425cb8c5") && ["/robotics", "/telematics", "/medicare"].every((h) => doc.includes(h)) && doc.includes("prefers-color-scheme") && doc.includes("GPU/TPU NOT_AVAILABLE") && doc.includes("LOCKED (0 of 5)") && doc.includes("needs real board"));

const failed = results.filter((r) => !r.pass);
for (const r of results) console.log((r.pass ? "PASS " : "FAIL ") + r.id + "  " + r.name + (r.detail ? "  [" + r.detail + "]" : ""));
console.log("\ncheck-uiux-pr5: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
process.exit(failed.length ? 1 : 0);
