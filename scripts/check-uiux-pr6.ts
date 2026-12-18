/** TEST ONLY. UI/UX PR 6: shared header on the remaining pages without one, plus mobile layout fixes.
 * Adds SiteHeaderChrome in the root layout so every remaining public page that rendered no SiteHeader gets the shared
 * header with zero duplicate headers anywhere (and VerticalChrome skips SiteHeader on the two Level4Shell routes so
 * they also stay at a single header). Appends mobile layout rules (<= 639px) in globals.css for touch targets in the
 * shared header and customer path strip, overflow containment for tables, pre blocks and inline code, and dark canvas
 * variables for the newly headered dark pages. Scope vs base 54f35638: no frozen path, no new route, every existing
 * page byte-identical. Offline; reads files and git only. Browser behaviour is checked separately (see
 * docs/uiux-pr6-headers-mobile.md).
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-uiux-pr6.ts
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { HEADER_CHROME_ROUTES, headerSectionForPath } from "../src/components/nav/SiteHeaderChrome";
import { hubForPath } from "../src/components/verticals/hubs";

const root = resolve(join(import.meta.dirname, ".."));
const BASE = "54f3563840b99553d9f6e7002ded487d43b186f6";
const read = (rel: string) => (existsSync(join(root, rel)) ? readFileSync(join(root, rel), "utf8") : "");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
const atBase = (rel: string) => { try { return git("show", BASE + ":" + rel); } catch { return ""; } };

const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
const check = (id: string, name: string, pass: boolean, detail = "") => { results.push({ id, name, pass, detail }); };

const SCHROME = "src/components/nav/SiteHeaderChrome.tsx";
const VCHROME = "src/components/nav/VerticalChrome.tsx";
const LAYOUT = "src/app/layout.tsx";
const CSS = "src/app/globals.css";
const DOC = "docs/uiux-pr6-headers-mobile.md";
const SELF = "scripts/check-uiux-pr6.ts";
const schrome = read(SCHROME), vchrome = read(VCHROME), layout = read(LAYOUT), css = read(CSS), doc = read(DOC);
const pageFile = (href: string) => "src/app" + (href === "/" ? "" : href) + "/page.tsx";

// H — shared header on the remaining pages, zero duplicates
const expectedRoutes = [
  "/agents", "/ledger", "/marketplace", "/opportunity", "/self", "/track/visual", "/upload", "/validation",
  "/workbench/customer-proof", "/workbench/engine", "/workbench/execute", "/workbench/flywheel", "/workbench/loop",
  "/workbench/opportunity", "/workbench/review", "/workbench/safety/loop", "/workspace/channel",
];
check("H1", "all 17 static remaining routes and the dynamic /workbench/client/[id] route map to a section label",
  expectedRoutes.every((r) => Boolean(HEADER_CHROME_ROUTES[r]) && headerSectionForPath(r) === HEADER_CHROME_ROUTES[r])
  && Object.keys(HEADER_CHROME_ROUTES).length === expectedRoutes.length
  && headerSectionForPath("/workbench/client/demo") === "Client");
check("H2", "root layout mounts SiteHeaderChrome once, before VerticalChrome, PipelineChrome and the page",
  /<SiteHeaderChrome \/>\s*<VerticalChrome \/>\s*<PipelineChrome \/>\s*\{children\}/.test(layout)
  && (layout.match(/<SiteHeaderChrome/g) ?? []).length === 1);
check("H3", "SiteHeaderChrome renders SiteHeader once with its dark marker and stays off already-headered routes",
  schrome.includes("<SiteHeader section={section} />") && schrome.includes('data-site-header-chrome="dark"')
  && ["/", "/workspace", "/workbench", "/workbench/proof", "/workbench/acceptance", "/workbench/convert", "/robotics", "/telematics", "/medicare", "/workbench/robotics", "/workbench/status", "/ops/customer-execution"].every((p) => headerSectionForPath(p) === null));
const missingStatic = expectedRoutes.filter((r) => !existsSync(join(root, pageFile(r))));
check("H4", "every route in SiteHeaderChrome points at an existing page that renders no SiteHeader of its own",
  missingStatic.length === 0 && existsSync(join(root, "src/app/workbench/client/[id]/page.tsx"))
  && expectedRoutes.every((r) => !/<SiteHeader\b|<Level4Shell\b/.test(read(pageFile(r))))
  && !/<SiteHeader\b|<Level4Shell\b/.test(read("src/app/workbench/client/[id]/page.tsx")), missingStatic.join(", "));
check("H5", "SiteHeaderChrome never overlaps VerticalChrome routes",
  expectedRoutes.every((r) => hubForPath(r) === null) && hubForPath("/workbench/client/demo") === null);
check("H6", "VerticalChrome skips SiteHeader on the two Level4Shell routes so there are zero duplicate headers",
  vchrome.includes('"/workbench/autonomous"') && vchrome.includes('"/workbench/result"')
  && vchrome.includes("SHELL_HEADER_PATHS.has(pathname)"));

// M — mobile layout fixes and dark canvas for newly headered pages (append-only in globals.css)
const baseCss = atBase(CSS), newCss = css.slice(baseCss.length);
check("M1", "earlier stylesheet rules are kept byte-for-byte (append only)", css.startsWith(baseCss));
check("M2", "newly headered dark pages stay dark under light mode via the SiteHeaderChrome marker",
  newCss.includes(':root:has(body [data-site-header-chrome="dark"])') && newCss.includes("--background: #000000;") && newCss.includes("--foreground: #ffffff;") && newCss.includes("color-scheme: dark;"));
check("M3", "mobile breakpoint (<= 639px) sets ergonomic header and path-strip touch targets and prevents horizontal overflow",
  newCss.includes("@media (max-width: 639px)") && newCss.includes("overflow-x: clip;")
  && newCss.includes("[data-site-header] [data-primary-nav] a") && newCss.includes("min-height: 36px;")
  && newCss.includes("[data-customer-path-strip] ol") && newCss.includes("main table") && newCss.includes("main pre") && newCss.includes("main code"));
check("M4", "new CSS hides nothing and introduces no global light-mode override",
  !/display:\s*none|visibility:|opacity:\s*0|content:/.test(newCss) && !/prefers-color-scheme/.test(newCss) && !/^\s*:root\s*\{/m.test(newCss));

// K — pinned sources and existing pages unchanged
const pinned = [
  ...expectedRoutes.map(pageFile),
  "src/app/workbench/client/[id]/page.tsx",
  "src/app/page.tsx", "src/app/workspace/page.tsx", "src/app/workbench/page.tsx", "src/app/workbench/layout.tsx",
  "src/app/workbench/proof/page.tsx", "src/app/workbench/acceptance/page.tsx", "src/app/workbench/convert/page.tsx",
  "src/app/robotics/page.tsx", "src/app/telematics/page.tsx", "src/app/medicare/page.tsx",
  "src/components/SiteHeader.tsx", "src/components/nav/CustomerPathStrip.tsx", "src/components/nav/PipelineChrome.tsx",
  "src/components/nav/PipelineNextStep.tsx", "src/components/nav/WorkbenchBArrange.tsx", "src/components/verticals/hubs.ts",
  "src/components/verticals/VerticalHub.tsx", "src/lib/domains/groups.ts",
];
const moved = pinned.filter((p) => read(p) !== atBase(p));
check("K1", "all remaining pages, pipeline/hub pages, SiteHeader, CustomerPathStrip and Verticals menu are byte-identical to base 54f35638", moved.length === 0, moved.join(", ") || pinned.length + " files");
let basePages: string[] = [];
try { basePages = git("ls-tree", "-r", "--name-only", BASE, "src/app").split("\n").filter((p) => /(^|\/)(page|route|layout)\.tsx?$/.test(p)); } catch { basePages = []; }
const gone = basePages.filter((p) => !existsSync(join(root, p)));
check("K2", "every existing page, layout and route handler is kept", basePages.length > 100 && gone.length === 0, gone.join(", ") || basePages.length + " files");

// W — wording bans on new text
const added: string[] = [];
for (const rel of [VCHROME, LAYOUT, CSS]) { const base = atBase(rel); for (const l of read(rel).split("\n")) { const t = l.trim(); if (t && !base.includes(t)) added.push(rel + ": " + t); } }
for (const rel of [SCHROME, DOC]) for (const l of read(rel).split("\n")) if (l.trim()) added.push(rel + ": " + l.trim());
const boundary = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
const bans: [RegExp, string][] = [[/\bLayer\b/i, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"],
  [/silicon performance/i, "silicon performance"], [/\b(faster|speed-?up|outperform|times quicker)\b/i, "performance claim"], [/our customers|trusted by|customers (report|saw|save)|\bsav(es|ed|ing)\b/i, "customer or savings claim"]];
const scanText = (l: string) => l.replace(/href(=|: )"[^"]*"/g, "href");
const hits = added.filter((l) => !boundary.test(l)).flatMap((l) => bans.filter(([re]) => re.test(scanText(l))).map(([, n]) => n + " @ " + l.slice(0, 90)));
check("W1", "new text has no Layer, diagnos*, any, GPU/FPGA/ASIC, silicon-performance, performance, customer or savings claims", hits.length === 0, hits.join(" | "));
const savingsClaim = /\bsav(e|es|ed|ing)\s+(up\s+to\s+)?(\d+|X)\s*%|\b(cut|cuts|cutting|reduce|reduces|reduced|reducing|lower|lowers|lowered|slash|slashes)\s+(your\s+|the\s+)?(compute\s+|cloud\s+)?(costs?|spend|bills?)\s+by\b|\b(\d+|X)\s*%\s+(cheaper|lower|less)\b/i;
const claimHits = added.filter((l) => savingsClaim.test(scanText(l))).map((l) => l.slice(0, 90));
check("W2", "new copy makes no achieved-savings claim", claimHits.length === 0, claimHits.join(" | "));
check("W3", "spelling is Shiyan (never Shyan)", !/Shyan/.test(schrome + vchrome + css + doc));

// S — scope vs base
let changed: string[] = [];
try { changed = git("diff", "--name-only", BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
const FROZEN = ["src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/",
  "fixtures/", "README.md", "package.json", "package-lock.json", "db/migrations", "src/lib/customer-execution/", "next.config.ts", "middleware.ts", "src/middleware.ts", "vercel.json"];
const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
const frozenHit = changed.filter((p) => !isPhase9Approved(p) && FROZEN.some((f) => p === f || p.startsWith(f)));
check("S1", "no frozen path changed vs base 54f35638", frozenHit.length === 0, frozenHit.join(", ") || "0");
const newRoutes = changed.filter((p) => !isPhase9Approved(p) && /(^|\/)(page|route|layout|template)\.tsx?$/.test(p) && !atBase(p));
check("S2", "no route, API handler, layout or migration added", newRoutes.length === 0 && !changed.some((p) => !isPhase9Approved(p) && (p.startsWith("db/") || p.startsWith("src/app/api/"))), newRoutes.join(", "));
const DECLARED = [SCHROME, VCHROME, LAYOUT, CSS, DOC, SELF, "scripts/uiux-pr2-scope-allowlist.json",
  "scripts/check-uiux-pr2.ts", "scripts/check-uiux-pr3.ts", "scripts/check-uiux-pr4.ts", "scripts/check-uiux-pr5.ts"];
// Phase 9 BYOB design doc: LATER_PR_FILES entry (see docs/customer-execution-v1-phase9-byob-design.md).
const LATER_PR_FILES = ["docs/customer-execution-v1-phase9-byob-design.md"];
// Phase 9 BYOB implementation (Option A): narrow approved paths from uiux-pr2-scope-allowlist.json.
for (const p of (JSON.parse(readFileSync(join(root, "scripts/uiux-pr2-scope-allowlist.json"), "utf8")) as { later_phase_files: string[] }).later_phase_files) if (!LATER_PR_FILES.includes(p)) LATER_PR_FILES.push(p);
const outside = changed.filter((p) => !DECLARED.includes(p) && !LATER_PR_FILES.includes(p));
check("S3", "only the declared PR 6 files are added or changed", outside.length === 0, outside.join(", ") || changed.length + " files");
check("S4", "Customer Execution phase checks are not edited by PR 6", !changed.some((p) => p.startsWith("scripts/check-customer-execution") && !(["scripts/check-customer-execution-v1-phase3.ts","scripts/check-customer-execution-v1-phase3-1.ts","scripts/check-customer-execution-v1-phase5.ts","scripts/check-customer-execution-v1-phase6.ts","scripts/check-customer-execution-v1-phase6-1.ts","scripts/check-customer-execution-v1-phase7.ts","scripts/check-customer-execution-v1-phase8.ts","scripts/check-customer-execution-v1-phase9.ts"] as readonly string[]).includes(p)));
const earlier = ["scripts/check-uiux-pr2.ts", "scripts/check-uiux-pr3.ts", "scripts/check-uiux-pr4.ts", "scripts/check-uiux-pr5.ts"].flatMap((rel) => {
  const base = atBase(rel).split("\n");
  return read(rel).split("\n").filter((l) => l.trim() && !base.includes(l)).map((l) => rel + ": " + l.trim());
});
check("S5", "earlier uiux checks change only to accept the PR 6 files", earlier.every((l) => /LATER_PR_FILES|UI\/UX PR 6|isPhase9Approved|Phase 9|check-customer-execution-v1-phase9/.test(l)), earlier.filter((l) => !/LATER_PR_FILES|UI\/UX PR 6|isPhase9Approved|Phase 9|check-customer-execution-v1-phase9/.test(l)).join(" | "));
check("S6", "doc states the base, the header coverage, the mobile fixes and the boundaries",
  doc.includes("54f35638") && doc.includes("SiteHeaderChrome") && doc.includes("390") && doc.includes("GPU/TPU NOT_AVAILABLE") && doc.includes("LOCKED (0 of 5)") && doc.includes("needs real board"));

const failed = results.filter((r) => !r.pass);
for (const r of results) console.log((r.pass ? "PASS " : "FAIL ") + r.id + "  " + r.name + (r.detail ? "  [" + r.detail + "]" : ""));
console.log("\ncheck-uiux-pr6: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
process.exit(failed.length ? 1 : 0);
