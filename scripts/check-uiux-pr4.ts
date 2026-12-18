/** TEST ONLY. UI/UX PR 4: proof, acceptance and paid conversion.
 * Shared header and customer path strip on the three steps with the right step highlighted, the next-step call to
 * action along the pipeline (Proof → Acceptance → Paid conversion → back to Workspace A), consistent dark styling,
 * Virtual Silicon only as labelled added evidence on proof and acceptance, wording bans on new text, and scope vs base
 * 068f2f6e (no frozen path, no new route, the step pages, their layouts and the evidence panels byte-identical).
 * Offline; reads files and git only. The browser behaviour is checked separately (see docs/uiux-pr4-proof-acceptance-convert.md).
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-uiux-pr4.ts
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { NEXT_STEPS, withWorkload } from "../src/components/nav/PipelineNextStep";
import { CUSTOMER_PATH_STEPS } from "../src/components/nav/CustomerPathStrip";

const root = resolve(join(import.meta.dirname, ".."));
const BASE = "068f2f6e9ef9bab6b5657797ff61d259422d3c6d";
const read = (rel: string) => (existsSync(join(root, rel)) ? readFileSync(join(root, rel), "utf8") : "");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
const atBase = (rel: string) => { try { return git("show", BASE + ":" + rel); } catch { return ""; } };

const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
const check = (id: string, name: string, pass: boolean, detail = "") => { results.push({ id, name, pass, detail }); };

const CHROME = "src/components/nav/PipelineChrome.tsx";
const NEXT = "src/components/nav/PipelineNextStep.tsx";
const STRIP = "src/components/nav/CustomerPathStrip.tsx";
const LAYOUT = "src/app/layout.tsx";
const CSS = "src/app/globals.css";
const DOC = "docs/uiux-pr4-proof-acceptance-convert.md";
const SELF = "scripts/check-uiux-pr4.ts";
const chrome = read(CHROME), next = read(NEXT), layout = read(LAYOUT), css = read(CSS), doc = read(DOC), strip = read(STRIP);

// H — header and strip with the right step highlighted
const steps = [["/workbench/proof", "proof", "Proof"], ["/workbench/acceptance", "acceptance", "Acceptance"], ["/workbench/convert", "convert", "Paid conversion"]] as const;
check("H1", "proof, acceptance and convert get the shared header and the strip, each with its own step highlighted",
  steps.every(([p, s, h]) => chrome.includes('"' + p + '": { step: "' + s + '", header: "' + h + '"')) && chrome.includes("<CustomerPathStrip current={route.step} />") && strip.includes('aria-current={active ? "step" : undefined}'));
check("H2", "the strip steps for the three pages point at the three pages", steps.every(([p, s]) => CUSTOMER_PATH_STEPS.some((x) => x.key === s && x.href === p)));
check("H3", "root layout mounts the chrome once before the page", /<PipelineChrome \/>\s*\{children\}/.test(layout) && (layout.match(/<PipelineChrome/g) ?? []).length === 1);
check("H4", "the highlighted step is scrolled into view on narrow screens, and the strip itself stays hook-free",
  chrome.includes('[data-customer-path-strip] [aria-current="step"]') && chrome.includes("list.scrollLeft") && !/use client|useState|useEffect/.test(strip));

// N — next-step call to action
const order = Object.entries(NEXT_STEPS).map(([from, s]) => from + ">" + s.href);
check("N1", "next steps run Proof → Acceptance → Paid conversion → back to Workspace A",
  JSON.stringify(order) === JSON.stringify(["/workbench/proof>/workbench/acceptance", "/workbench/acceptance>/workbench/convert", "/workbench/convert>/workspace"]));
check("N2", "previous steps run Workbench B ← Proof ← Acceptance ← Paid conversion",
  NEXT_STEPS["/workbench/proof"]!.previous.href === "/workbench#run-your-workload" && NEXT_STEPS["/workbench/acceptance"]!.previous.href === "/workbench/proof" && NEXT_STEPS["/workbench/convert"]!.previous.href === "/workbench/acceptance");
check("N3", "the call to action renders after the page (root layout) and compactly in the chrome on the three steps only",
  /\{children\}\s*<PipelineNextStep placement="bottom" \/>/.test(layout) && chrome.includes('{route.header && route.step !== "workbench" ? <PipelineNextStep placement="top" /> : null}') && next.includes("const step = NEXT_STEPS[pathname];") && next.includes("if (!step) return null;"));
check("N4", "only a well-formed workload id is carried along, never a key or other query values",
  withWorkload("/workbench/convert", "wl-0123456789abcdef0123456789abcdef") === "/workbench/convert?workload=wl-0123456789abcdef0123456789abcdef"
  && withWorkload("/workbench/convert", "x&key=1") === "/workbench/convert" && withWorkload("/workbench/convert", null) === "/workbench/convert" && !/Authorization|apiKey|api_key|TENANT|localStorage|sessionStorage/i.test(next));
check("N5", "conversion stays a human decision, and the call to action makes no purchase, fetch or API call",
  NEXT_STEPS["/workbench/acceptance"]!.note.includes("human decision") && !/fetch\(|\/api\/|onClick/.test(next));
check("N6", "the convert step wording names the problem being worked on (solving the compute cost problem), not a result",
  NEXT_STEPS["/workbench/convert"]!.note.includes("solving the compute cost problem"));

// D — dark styling, scoped to the three steps
check("D1", "dark styling is scoped to the three steps through the route chrome marker",
  ["proof", "acceptance", "convert"].every((s) => css.includes('body:has([data-pipeline-chrome="' + s + '"])')) && !css.slice(atBase(CSS).length).includes('data-pipeline-chrome="workbench"'));
check("D2", "the light acceptance panel and text are restyled dark (white panel, neutral text, dark button)",
  css.includes('body:has([data-pipeline-chrome="acceptance"]) .bg-white {') && css.includes("main .text-neutral-600") && css.includes("main .bg-neutral-900") && css.includes(".bg-white .text-emerald-700"));
check("D3", "the earlier stylesheet rules are kept (append only)", css.startsWith(atBase(CSS)));
check("D4", "no display:none, visibility or content hiding in the new rules", !/display:\s*none|visibility:|opacity:\s*0|content:/.test(css.slice(atBase(CSS).length)));

// V — Virtual Silicon only as added evidence on proof and acceptance
check("V1", "the Virtual Silicon note stays on proof and acceptance only, labelled added evidence and SIMULATION_ONLY",
  chrome.includes('header: "Proof", addedEvidence: true') && chrome.includes('header: "Acceptance", addedEvidence: true') && !/convert[^\n]*addedEvidence/.test(chrome) && chrome.includes("only as added evidence") && chrome.includes("SIMULATION_ONLY"));
check("V2", "the call to action never mentions Virtual Silicon", !/virtual silicon|silicon/i.test(next));

// K — pinned sources unchanged
const pinned = ["src/app/workbench/proof/page.tsx", "src/app/workbench/acceptance/page.tsx", "src/app/workbench/acceptance/layout.tsx", "src/app/workbench/convert/page.tsx",
  "src/app/workbench/convert/layout.tsx", "src/app/workbench/layout.tsx", "src/app/workbench/page.tsx", "src/components/customer-execution/MeasuredExecutionEvidence.tsx",
  "src/components/customer-execution/MeasuredCostEvidence.tsx", "src/components/capability/VirtualSiliconEvidenceEntry.tsx", STRIP, "src/components/nav/WorkbenchBArrange.tsx"];
const moved = pinned.filter((p) => read(p) !== atBase(p));
check("K1", "step pages, their layouts, the evidence panels, the strip and the Workbench B arrangement are byte-identical to base 068f2f6e", moved.length === 0, moved.join(", "));
check("K2", "vertical pages are kept", ["src/app/workbench/robotics/page.tsx", "src/app/workbench/status/page.tsx", "src/app/workbench/medicare/page.tsx"].every((p) => existsSync(join(root, p))));

// W — wording bans on new text
const added: string[] = [];
for (const rel of [CHROME, LAYOUT, CSS, "scripts/check-uiux-pr2.ts", "scripts/check-uiux-pr3.ts"]) { const base = atBase(rel); for (const l of read(rel).split("\n")) { const t = l.trim(); if (t && !base.includes(t)) added.push(rel + ": " + t); } }
for (const rel of [NEXT, DOC]) for (const l of read(rel).split("\n")) if (l.trim()) added.push(rel + ": " + l.trim());
const boundary = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
const bans: [RegExp, string][] = [[/\bLayer\b/i, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"],
  [/silicon performance/i, "silicon performance"], [/\b(faster|speed-?up|outperform|times quicker)\b/i, "performance claim"], [/our customers|trusted by|customers (report|saw|save)|\bsav(es|ed|ing)\b/i, "customer or savings claim"]];
const scanText = (l: string) => l.replace(/href(=|: )"[^"]*"/g, "href");
const hits = added.filter((l) => !boundary.test(l)).flatMap((l) => bans.filter(([re]) => re.test(scanText(l))).map(([, n]) => n + " @ " + l.slice(0, 90)));
check("W1", "new text has no Layer, diagnos*, any, GPU/FPGA/ASIC, silicon-performance, performance, customer or savings claims", hits.length === 0, hits.join(" | "));
const savingsClaim = /\bsav(e|es|ed|ing)\s+(up\s+to\s+)?(\d+|X)\s*%|\b(cut|cuts|cutting|reduce|reduces|reduced|reducing|lower|lowers|lowered|slash|slashes)\s+(your\s+|the\s+)?(compute\s+|cloud\s+)?(costs?|spend|bills?)\s+by\b|\b(\d+|X)\s*%\s+(cheaper|lower|less)\b/i;
const claimHits = added.filter((l) => savingsClaim.test(scanText(l))).map((l) => l.slice(0, 90));
check("W2", "new copy makes no achieved-savings claim", claimHits.length === 0, claimHits.join(" | "));
check("W3", "spelling is Shiyan (never Shyan)", !/Shyan/.test(next + chrome + css + doc));

// S — scope vs base
let changed: string[] = [];
try { changed = git("diff", "--name-only", BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
const FROZEN = ["src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/",
  "fixtures/", "README.md", "package.json", "package-lock.json", "db/migrations", "src/lib/customer-execution/", "next.config.ts", "middleware.ts", "src/middleware.ts", "vercel.json"];
const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
const frozenHit = changed.filter((p) => !isPhase9Approved(p) && FROZEN.some((f) => p === f || p.startsWith(f)));
check("S1", "no frozen path changed vs base 068f2f6e", frozenHit.length === 0, frozenHit.join(", ") || "0");
// UI/UX PR 5: the three vertical hub routes are added on purpose (see docs/uiux-pr5-vertical-hubs.md).
const PR5_HUB_ROUTES = ["src/app/robotics/page.tsx", "src/app/telematics/page.tsx", "src/app/medicare/page.tsx"];
check("S2", "no route, API handler, layout file or migration added", !changed.some((p) => !isPhase9Approved(p) && /(^|\/)(page|route|layout|template)\.tsx?$/.test(p) && !atBase(p) && !PR5_HUB_ROUTES.includes(p)) && !changed.some((p) => !isPhase9Approved(p) && p.startsWith("db/")));
const DECLARED = [CHROME, NEXT, LAYOUT, CSS, DOC, SELF, "scripts/check-uiux-pr2.ts", "scripts/check-uiux-pr3.ts", "scripts/uiux-pr2-scope-allowlist.json"];
// UI/UX PR 5: later PR files (see docs/uiux-pr5-vertical-hubs.md); each later check scans its own files.
const LATER_PR_FILES = ["src/components/front/FrontSections.tsx", "src/app/robotics/page.tsx", "src/app/telematics/page.tsx", "src/app/medicare/page.tsx", "src/components/nav/VerticalChrome.tsx", "src/components/verticals/VerticalHub.tsx", "src/components/verticals/hubs.ts", "scripts/check-uiux-pr5.ts", "docs/uiux-pr5-vertical-hubs.md", "scripts/check-uiux-pr1.ts"];
// UI/UX PR 6: LATER_PR_FILES entries (see docs/uiux-pr6-headers-mobile.md).
LATER_PR_FILES.push("src/components/nav/SiteHeaderChrome.tsx", "scripts/check-uiux-pr6.ts", "docs/uiux-pr6-headers-mobile.md", "scripts/check-uiux-pr5.ts");
// Phase 9 BYOB design doc: LATER_PR_FILES entry (see docs/customer-execution-v1-phase9-byob-design.md).
LATER_PR_FILES.push("docs/customer-execution-v1-phase9-byob-design.md");
// Phase 9 BYOB implementation (Option A): narrow approved paths from uiux-pr2-scope-allowlist.json.
for (const p of (JSON.parse(readFileSync(join(root, "scripts/uiux-pr2-scope-allowlist.json"), "utf8")) as { later_phase_files: string[] }).later_phase_files) if (!LATER_PR_FILES.includes(p)) LATER_PR_FILES.push(p);
const outside = changed.filter((p) => !DECLARED.includes(p) && !LATER_PR_FILES.includes(p));
check("S3", "only the declared PR 4 files are added or changed", outside.length === 0, outside.join(", ") || changed.length + " files");
check("S4", "Customer Execution phase checks are not edited by PR 4", !changed.some((p) => p.startsWith("scripts/check-customer-execution") && !(["scripts/check-customer-execution-v1-phase3.ts","scripts/check-customer-execution-v1-phase3-1.ts","scripts/check-customer-execution-v1-phase5.ts","scripts/check-customer-execution-v1-phase6.ts","scripts/check-customer-execution-v1-phase6-1.ts","scripts/check-customer-execution-v1-phase7.ts","scripts/check-customer-execution-v1-phase8.ts","scripts/check-customer-execution-v1-phase9.ts"] as readonly string[]).includes(p)));
check("S5", "doc states the base, the behaviour changes and the boundaries", doc.includes("068f2f6e") && doc.includes("Next step") && doc.includes("added evidence") && doc.includes("GPU/TPU NOT_AVAILABLE") && doc.includes("LOCKED (0 of 5)") && doc.includes("needs real board"));

const failed = results.filter((r) => !r.pass);
for (const r of results) console.log((r.pass ? "PASS " : "FAIL ") + r.id + "  " + r.name + (r.detail ? "  [" + r.detail + "]" : ""));
console.log("\ncheck-uiux-pr4: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
process.exit(failed.length ? 1 : 0);
