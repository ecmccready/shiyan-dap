/** TEST ONLY. UI/UX PR 1: front page (Commercial Entry) and the one shared header.
 * Structure and order of the front page, the header nav and Verticals menu, wording bans on new text, every old
 * Domains link and old header link still reachable, kept content, internal links, and no frozen-path edits vs base 288a1b5b.
 * Offline; reads files and git only.
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-uiux-pr1.ts
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DOMAIN_GROUPS, DOMAIN_ITEMS } from "../src/lib/domains/groups";

const root = resolve(join(import.meta.dirname, ".."));
const BASE = "288a1b5b0036bea6376c77011f417d88b7ee1bdc";
const read = (rel: string) => (existsSync(join(root, rel)) ? readFileSync(join(root, rel), "utf8") : "");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const atBase = (rel: string) => { try { return git("show", BASE + ":" + rel); } catch { return ""; } };

const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
const check = (id: string, name: string, pass: boolean, detail = "") => { results.push({ id, name, pass, detail }); };

const PAGE = "src/app/page.tsx";
const DOOR = "src/components/SemiconductorDoor.tsx";
const FRONT = "src/components/front/FrontSections.tsx";
const HEADER = "src/components/SiteHeader.tsx";
const MENU = "src/components/DomainsDropdown.tsx";
const GROUPS = "src/lib/domains/groups.ts";
const LAYOUT = "src/app/layout.tsx";
const DOC = "docs/uiux-pr1-front-page-nav.md";
const SELF = "scripts/check-uiux-pr1.ts";
const page = read(PAGE), door = read(DOOR), front = read(FRONT), header = read(HEADER), menu = read(MENU), layout = read(LAYOUT), doc = read(DOC);

// A — front page structure and order
check("A1", "the hero (SemiconductorDoor) is the first child of <main>", /<main[^>]*>\s*<SemiconductorDoor\s*\/>/.test(page));
const order = ["<SemiconductorDoor />", "<LiveCpuProof />", "<DeclareAssetsProof />", 'id="customer-path"', "<CustomerPath />", "<ComputeJourney />", "<FrontWhatYouGet />",
  'id="compute-stages"', "<StageOne />", "<StageTwoIntro />", "<SiliconReference />", "<VerifiedComputeWin />", 'href="/workbench/virtual-silicon"', "<StageThree />",
  'id="research-standards"', 'id="universal-improvement"', 'id="capability-framework"', "<OtherVerticals />", 'id="evidence-status"', 'id="measured-improvement"', "<FrontFooter />"];
const at = order.map((m) => page.indexOf(m));
check("A2", "front page sections render in the planned order", at.every((v, i) => v >= 0 && (i === 0 || v > at[i - 1]!)), order.filter((m, i) => at[i]! < 0 || (i > 0 && at[i]! <= at[i - 1]!)).join(", "));
check("A3", "hero keeps the h1 Compute / Silicon and states the line", /<h1[^>]*>\s*Compute \/ Silicon\s*<\/h1>/.test(door) && door.includes("Measurable computational improvement, with proof you can check."));
const heroAt = door.indexOf("export default function SemiconductorDoor");
const hero = door.slice(heroAt, door.indexOf("export function ComputeJourney"));
const btn = (href: string, label: string) => new RegExp('href="' + href.replace(/[/#]/g, (c) => "\\" + c) + '"[^>]*>\\s*' + label + "\\s*<").test(hero);
check("A4", "hero buttons: Run a workload, Start an assessment, See the proof", btn("/workbench#run-your-workload", "Run a workload") && btn("/assess", "Start an assessment") && btn("/workbench/proof", "See the proof"));
check("A5", "hero frames Declare, Assets & Proof and the framing sentence", hero.includes("Declare, Assets &amp; Proof") && hero.includes("Aethel Node is a persistent optimization and evidence system"));
check("A6", "live proof section is static: no fetch, no API path, no run figures", !/fetch\(|\/api\//.test(front) && front.includes('id="live-proof"') && front.includes("This page shows no run figures"));
check("A7", "customer pipeline in order, ending back at Workspace A", /"Commercial Entry"[\s\S]*"Workspace A"[\s\S]*"Workbench B"[\s\S]*"Proof"[\s\S]*"Acceptance"[\s\S]*"Paid conversion"[\s\S]*"back to Workspace A"/.test(front.slice(front.indexOf("CUSTOMER_PIPELINE"))));
check("A8", "commercial path: assessment, characterization, optimization, proof, pilot or license", /"Assessment"[\s\S]*"Characterization"[\s\S]*"Optimization"[\s\S]*"Proof"[\s\S]*"Pilot or license"/.test(front.slice(front.indexOf("COMMERCIAL_PATH"))));
check("A9", "what you get states the hypothesis sentence", front.includes("Commercial outcomes, including savings, retention and willingness to pay, remain hypotheses until demonstrated with external customers."));
check("A10", "three stages: 1 live on CPU, 2 simulation only, 3 planned and not built", front.includes("Stage 1 · LIVE ON CPU") && front.includes("Stage 2 · SIMULATION ONLY") && front.includes("Stage 3 · PLANNED, NOT BUILT") && front.includes("Bring your own board"));
check("A11", "the former reference card and five-stage journey are kept (stage 2 and the customer path)", door.includes("data-reference-card") && door.includes("export function SiliconReference") && /export function ComputeJourney\(\) \{\s*return <CustomerJourney \/>;/.test(door) && door.includes("The moat is software → virtualware → hardware."));
const lines7 = ["CPU is the sole live customer execution substrate.", "GPU/TPU NOT_AVAILABLE.", "Virtual Silicon SIMULATION_ONLY.", "4D-SCP STUB_ONLY.", "Physical chip NOT_ESTABLISHED.", "Acquisition gate LOCKED (0 of 5).", 'Physical board remains \\"needs real board\\".'];
check("A12", "footer renders the seven-line boundary strip", lines7.every((l) => front.includes(l)) && front.includes("BOUNDARY_LINES.map") && front.includes("data-boundary-strip"));
check("A13", "other verticals are links only, never page headlines", ["/workbench/robotics", "/workbench/status", "/workbench/medicare"].every((h) => front.includes('href: "' + h + '"'))
  && !/<h[12][^>]*>\s*(Physical AI \/ Robotics|Telematics \/ Governance|Telemetry \/ Governance|Medicare)/.test(page + front));
check("A14", "robotics transfer note moved off the front page and still renders on its three pages", !page.includes("<SiliconRoboticsTransfer")
  && ["src/app/workbench/robotics/page.tsx", "src/app/workbench/universal-improvement/page.tsx", "src/app/workbench/compute-proof/page.tsx"].every((p) => read(p).includes("<SiliconRoboticsTransfer")));
check("A15", "cross-vertical status lines kept in a labelled lower section", page.includes("Evidence status and boundaries") && page.includes("data-robotics-note") && page.includes("Medicare intelligence is a public-data fixture") && page.includes("bridge the gap between silicon performance and real-world physical autonomy"));
check("A16", "site title is Shiyan DAP", /title:\s*"Shiyan DAP",/.test(layout));

// K — kept content: every base text line of the front page and door is still present, apart from the declared changes
const declaredGone = new Set([
  'import SemiconductorDoor from "@/components/SemiconductorDoor";', 'import { SiliconRoboticsTransfer } from "@/components/SiliconRoboticsTransfer";', '<SiliconRoboticsTransfer tone="dark" variant="note" />',
  '<main className="mx-auto max-w-5xl min-w-0 space-y-16 px-6 py-8">', '<h2 className="text-xl font-semibold">Aethel Virtual Silicon</h2>', '<h2 className="text-xl font-semibold">Measured improvement</h2>',
  '<h2 className="text-xl font-semibold">Boundaries</h2>', "/** Compute / Silicon lead. Numbers come from the Versa summary fixture. */",
  '<section id="compute-silicon" data-silicon="compute-silicon" className="scroll-mt-8 space-y-8">', '<h1 className="text-4xl font-bold tracking-tight">Compute / Silicon</h1>',
  '<h2 className="text-xl font-semibold">v0.1.31 Versa UART image</h2>', '<h3 className="text-xl font-semibold">Engineering problem</h3>', '<h3 className="text-xl font-semibold">From workload to proof package</h3>',
]);
const nowFront = page + door + front;
const lost: string[] = [];
for (const rel of [PAGE, DOOR]) for (const l of atBase(rel).split("\n").map((x) => x.trim())) {
  if (l.length < 3 || declaredGone.has(l) || l.startsWith("description: \u0060Compute / Silicon leads") || l.startsWith('<span className="text-zinc-300">Domain selector.</span>')) continue;
  if (!nowFront.includes(l)) lost.push(rel + ": " + l.slice(0, 80));
}
check("K1", "no base front-page or reference line lost (only declared heading-level, import and robotics-note moves)", lost.length === 0, lost.join(" | "));

// H — header and Verticals menu
const nav = [...header.matchAll(/\{ href: "([^"]+)", label: "([^"]+)" \}/g)].map((m) => m[2] + "|" + m[1]);
check("H1", "primary nav: Compute / Silicon, Run a workload, Proof, Pilot", nav.join(" ; ") === "Compute / Silicon|/#compute-stages ; Run a workload|/workbench#run-your-workload ; Proof|/workbench/proof ; Pilot|/workbench/pilot", nav.join(" ; "));
check("H2", "brand is always Shiyan DAP (no Aethel Node default, brand prop ignored)", header.includes(">\n            Shiyan DAP\n") && !header.includes('brand = "Aethel Node"') && !header.includes("{brand}"));
check("H3", "the header renders the Verticals menu", header.includes("<DomainsDropdown />") && menu.includes(">Verticals</span>") && menu.includes('aria-label="Verticals menu"'));
const baseItems = [...atBase(GROUPS).matchAll(/href: "([^"]+)"/g)].map((m) => m[1]!);
const nowHrefs = new Set(DOMAIN_ITEMS.map((i) => i.href));
const lostMenu = baseItems.filter((h) => !nowHrefs.has(h));
check("H4", "every base Domains link is still in the Verticals menu (" + baseItems.length + ")", baseItems.length > 40 && lostMenu.length === 0 && DOMAIN_ITEMS.length === baseItems.length, lostMenu.join(", "));
const baseHeaderHrefs = [...atBase(HEADER).matchAll(/href: "([^"]+)"/g)].map((m) => m[1]!);
const reach = new Set([...nowHrefs, ...nav.map((n) => n.split("|")[1]!)]);
const lostHeader = baseHeaderHrefs.filter((h) => !reach.has(h));
check("H5", "every base header link is reachable from the nav or the Verticals menu", baseHeaderHrefs.length > 5 && lostHeader.length === 0, lostHeader.join(", "));
const labels = DOMAIN_GROUPS.map((g) => g.label);
check("H6", "group labels renamed: Telematics / Governance, Global Health Evidence", labels.includes("Telematics / Governance") && labels.includes("Global Health Evidence") && !labels.includes("Telemetry / Governance") && !labels.includes("Global Misdiagnosis"));
check("H7", "no menu or nav label contains diagnos*", ![...labels, ...DOMAIN_ITEMS.map((i) => i.label), ...nav].some((l) => /diagnos/i.test(l)));
const compute = DOMAIN_GROUPS[0]!;
check("H8", "Offer, Pilot and Acquisition agent are in Compute / Silicon and only there", compute.label === "Compute / Silicon" && ["/workbench/offer", "/workbench/pilot", "/workbench/acquisition"].every((h) => compute.items.some((i) => i.href === h) && DOMAIN_ITEMS.filter((i) => i.href === h).length === 1));
check("H9", "the Run a workload anchor exists on Workbench B (panel id, unchanged)", read("src/lib/customer-execution/runner-view.ts").includes('RUNNER_PANEL_ID = "run-your-workload"') && read("src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx").includes("id={RUNNER_PANEL_ID}") && read("src/app/workbench/page.tsx").includes("<CustomerWorkloadRunner />"));

// L — internal links resolve
const hrefs = new Set<string>();
for (const t of [page, door, front, header]) {
  for (const m of t.matchAll(/href="(\/[^"]*)"/g)) hrefs.add(m[1]!);
  for (const m of t.matchAll(/href: "(\/[^"]*)"/g)) hrefs.add(m[1]!);
}
const missing = [...hrefs].filter((h) => { const p = h.split("#")[0]!.split("?")[0]!; return !existsSync(join(root, p === "/" ? PAGE : "src/app" + p + "/page.tsx")); });
check("L1", "front page, hero, sections and header links resolve to existing pages (" + hrefs.size + ")", missing.length === 0, missing.join(", "));

// W — wording bans on new text (lines not present anywhere in the base versions)
const baseText = [PAGE, DOOR, HEADER, MENU, GROUPS, LAYOUT].map(atBase).join("\n");
const added: string[] = [];
for (const rel of [PAGE, DOOR, FRONT, HEADER, MENU, GROUPS, LAYOUT]) for (const l of read(rel).split("\n")) { const t = l.trim(); if (t && !baseText.includes(t)) added.push(rel + ": " + t); }
const boundary = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
const bans: [RegExp, string][] = [[/\bLayer\b/i, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"],
  [/\b(faster|speed-?up|outperform|times quicker)\b/i, "performance claim"], [/our customers|trusted by|customers (report|saw|save)|\bsav(es|ed|ing)\b/i, "customer or savings claim"]];
// Route paths stay as they are (labels change, URLs never do), so href values are not scanned.
const scanText = (l: string) => l.replace(/href(=|: )"[^"]*"/g, "href");
const hits = added.filter((l) => !boundary.test(l) && !l.includes("Commercial outcomes, including savings")).flatMap((l) => bans.filter(([re]) => re.test(scanText(l))).map(([, n]) => n + " @ " + l.slice(0, 90)));
check("W1", "new text has no Layer, diagnos*, any, GPU/FPGA/ASIC, performance, customer or savings claims", hits.length === 0, hits.join(" | "));
check("W2", "spelling is Shiyan (never Shyan)", !/Shyan/.test(page + door + front + header + layout + doc));

// S — scope vs base
let changed: string[] = [];
try { changed = git("diff", "--name-only", BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
const FROZEN = ["src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/",
  "fixtures/", "README.md", "package.json", "package-lock.json", "tsconfig.tsbuildinfo", "db/migrations", "src/lib/customer-execution/", "next.config.ts", "middleware.ts", "src/middleware.ts", "vercel.json"];
const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
const frozenHit = changed.filter((p) => !isPhase9Approved(p) && FROZEN.some((f) => p === f || p.startsWith(f)));
check("S1", "no frozen path changed vs base 288a1b5b", frozenHit.length === 0, frozenHit.join(", ") || "0");
// UI/UX PR 5: the three vertical hub routes are added on purpose (see docs/uiux-pr5-vertical-hubs.md).
const PR5_HUB_ROUTES = ["src/app/robotics/page.tsx", "src/app/telematics/page.tsx", "src/app/medicare/page.tsx"];
check("S2", "no route, API handler or migration added", !changed.some((p) => !isPhase9Approved(p) && /(^|\/)(page|route|layout)\.tsx?$/.test(p) && !atBase(p) && !PR5_HUB_ROUTES.includes(p)) && !changed.some((p) => !isPhase9Approved(p) && (p.startsWith("db/") || p.startsWith("src/app/api/"))));
const DECLARED = [PAGE, LAYOUT, HEADER, MENU, DOOR, FRONT, GROUPS, DOC, SELF, "scripts/check-semiconductor-nav.ts", "scripts/check-domain-rank.ts", "scripts/check-universal-improvement.ts",
  "scripts/check-proof-to-pilot.ts", "scripts/check-customer-execution-v1.ts", "scripts/check-customer-execution-v1-phase2.ts", "scripts/check-customer-execution-v1-phase3.ts",
  "scripts/check-customer-execution-v1-phase3-1.ts", "scripts/check-customer-execution-v1-phase4.ts", "scripts/check-customer-execution-v1-phase5.ts", "scripts/check-customer-execution-v1-phase6.ts",
  "scripts/check-customer-execution-v1-phase6-1.ts", "scripts/check-customer-execution-v1-phase7.ts", "scripts/check-customer-execution-v1-phase8.ts"];
// Later PRs: files UI/UX PR 2 adds or changes on purpose (see docs/uiux-pr2-workspace-a-path-strip.md); each later check scans its own files.
const LATER_PR_FILES = [
  "src/app/workspace/page.tsx", "src/app/workbench/start/page.tsx", "src/app/emergence/page.tsx", "src/components/LatestVerified.tsx",
  "src/components/nav/CustomerPathStrip.tsx", "src/components/nav/PipelineChrome.tsx", "docs/uiux-pr2-workspace-a-path-strip.md", "scripts/check-uiux-pr2.ts",
  "src/components/metric/CoreMetric.tsx",
  "src/app/workbench/compute-proof/page.tsx", "src/components/capability/CustomerSavingsBoundary.tsx",

  "scripts/uiux-pr2-scope-allowlist.json",
];
// UI/UX PR 2: later-phase files named in "scripts/uiux-pr2-scope-allowlist.json" (names that cannot appear here; see docs/uiux-pr2-workspace-a-path-strip.md).
try { LATER_PR_FILES.push(...(JSON.parse(readFileSync(join(root, "scripts/uiux-pr2-scope-allowlist.json"), "utf8")) as { later_phase_files: string[] }).later_phase_files); } catch { /* "scripts/uiux-pr2-scope-allowlist.json" absent: no extra allowlist */ }
const outside = changed.filter((p) => !DECLARED.includes(p) && !LATER_PR_FILES.includes(p));
check("S3", "only the declared PR 1 files are added or changed", outside.length === 0, outside.join(", ") || changed.length + " files");
const untouched = ["src/app/workspace/page.tsx", "src/app/workbench/page.tsx", "src/app/workbench/proof/page.tsx", "src/app/workbench/acceptance/page.tsx", "src/app/workbench/convert/page.tsx"];
check("S4", "Workbench B, proof, acceptance and convert pages are untouched (later PRs; PR 2 files allowlisted)", untouched.every((p) => !changed.includes(p) || LATER_PR_FILES.includes(p)) && !changed.some((p) => (p.startsWith("src/app/workbench/") || p.startsWith("src/app/workspace/")) && !LATER_PR_FILES.includes(p)));
check("S5", "doc states the base, what moved, and the boundaries", doc.includes("288a1b5b") && doc.includes("SiliconRoboticsTransfer") && doc.includes("GPU/TPU NOT_AVAILABLE") && doc.includes("LOCKED (0 of 5)") && doc.includes("needs real board"));

const failed = results.filter((r) => !r.pass);
for (const r of results) console.log((r.pass ? "PASS " : "FAIL ") + r.id + "  " + r.name + (r.detail ? "  [" + r.detail + "]" : ""));
console.log("\ncheck-uiux-pr1: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
process.exit(failed.length ? 1 : 0);
