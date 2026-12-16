/** TEST ONLY. Semiconductor journey pages stay free of other-domain copy, and front-door links resolve.
 * The front door (src/app/page.tsx) leads with Compute / Silicon and may name Medicare and the selector domains.
 * The Compute / Silicon lead (SemiconductorDoor) may not.
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-semiconductor-nav.ts
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import summary from "../fixtures/scp/versa-bitstream/summary.json";
import { DOMAIN_GROUPS } from "../src/lib/domains/groups";
import { JOURNEY } from "../src/lib/semiconductor/journey";
import {
  ADVANTAGE_LIMIT,
  FEEDS_NEXT,
  LOOP_LAYERS,
  RETENTION_SENTENCE,
  versa,
} from "../src/lib/semiconductor/loop";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const silicon = "src/components/SemiconductorDoor.tsx";
const frontDoor = "src/app/page.tsx";
const journeyPages = [
  silicon,
  "src/app/assess/page.tsx",
  "src/app/journey/characterize/page.tsx",
  "src/app/journey/optimize/page.tsx",
  "src/app/journey/prove/page.tsx",
  "src/app/journey/deploy/page.tsx",
  "src/app/workbench/reference-ledger/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  "src/app/workbench/acquisition/page.tsx",
];
const linkedPages = [frontDoor, ...journeyPages];
const forbidden = /\b(Medicare|ACA|Misdiagnosis|healthcare)\b/i;
const bridge = "bridge the gap between silicon performance and real-world physical autonomy";
const roboticsRoutes = [
  "/workbench/robotics",
  "/workbench/robotics/benchmark",
  "/workbench/robotics/value",
  "/workbench/robotics/experiment",
  "/workbench/robotics/policies",
];

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

function visibleText(block: string): string {
  return block
    .replace(/className="[^"]*"/g, " ")
    .replace(/className=\{[^}]*\}/g, " ")
    .replace(/href="[^"]*"/g, " ")
    .replace(/title="[^"]*"/g, " ")
    .replace(/\{[^{}]*\}/g, " ")
    .replace(/<[^>]+>/g, " ");
}

/** Digits are refused unless that same source is labeled synthetic and cites a fixture. */
function roboticsDigitsOk(source: string, text: string): boolean {
  const hasDigit = /\d/.test(text);
  const hasUnit = /%|MHz|ΔΦ|delta_phi|success rate/i.test(text);
  if (!hasDigit && !hasUnit) return true;
  return /synthetic/i.test(source) && /fixtures\//.test(source) && !hasUnit;
}

for (const rel of journeyPages) {
  check(`${rel} has no other-domain terms`, !forbidden.test(read(rel)));
}

for (const stage of JOURNEY) {
  const file = stage.href === "/assess"
    ? "src/app/assess/page.tsx"
    : `src/app${stage.href}/page.tsx`;
  check(`${stage.n} ${stage.name} page exists`, existsSync(join(root, file)));
}

const hrefs = new Set<string>();
const loopSources = [
  "src/components/LoopStrip.tsx",
  "src/lib/semiconductor/loop.ts",
];
for (const rel of [...linkedPages, ...loopSources]) {
  const text = read(rel);
  for (const m of text.matchAll(/href="(\/[^"#?]*)/g)) hrefs.add(m[1]!);
  for (const m of text.matchAll(/href:\s*"(\/[^"#?]*)"/g)) hrefs.add(m[1]!);
}
const missing: string[] = [];
for (const href of [...hrefs].sort()) {
  if (href.startsWith("/api/")) continue;
  const file = href === "/" ? frontDoor : `src/app${href}/page.tsx`;
  if (!existsSync(join(root, file))) missing.push(`${href} -> ${file}`);
}
check(`internal links resolve (${hrefs.size} hrefs)`, missing.length === 0, missing.join("\n"));

const front = read(frontDoor);
const door = read(silicon);
const readme = read("README.md");

check("bridge language on the front door", front.includes(bridge));
check("bridge language in the README", readme.includes(bridge));
check("front door h1 is Compute / Silicon", /<h1[^>]*>\s*Compute \/ Silicon\s*<\/h1>/.test(door));
check("Compute / Silicon is the first content section",
  /<main[^>]*>\s*<SemiconductorDoor\s*\/>/.test(front)
  && door.includes('data-silicon="compute-silicon"')
  && door.includes("Semiconductor / FPGA"));
check("moat sentence on the door", door.includes("software → virtualware → hardware"));
check("moat sentence in the README", readme.includes("software → virtualware → hardware"));
check("moat sits above the reference card",
  door.indexOf("software → virtualware → hardware") >= 0
  && door.indexOf("software → virtualware → hardware") < door.indexOf("data-reference-card"));
check("robotics and governance are not homepage headlines",
  !/<h[12][^>]*>\s*Physical AI \/ Robotics\s*<\/h[12]>/.test(front)
  && !/<h[12][^>]*>\s*Telemetry \/ Governance\s*<\/h[12]>/.test(front));
check("README names silicon, robotics, and governance",
  readme.includes("Compute / Silicon") && readme.includes("Physical AI / Robotics") && readme.includes("Telemetry / Governance"));
check("other domains are not a heading",
  !/<h[12][^>]*>[^<]*Misdiagnosis/.test(front) && !/<h[12][^>]*>[^<]*\bACA\b/.test(front) && !/<h[12][^>]*>[^<]*Misdiagnosis/.test(door));

const cardAt = door.indexOf("data-reference-card");
const card = cardAt >= 0 ? door.slice(cardAt) : "";
const cardLabels = [
  "v0.1.31",
  "Not yet physically validated",
  "bitstream ready, awaiting physical board",
  "bit-exact",
  "TRELLIS_COMB",
  "seeds routed",
  "Median Fmax",
  "utilization",
];
check("reference card marker", cardAt >= 0);
for (const label of cardLabels) check(`reference card label: ${label}`, card.includes(label));
check("power label uses the fixture field", /Power:\s*\{summary\.power\}\./.test(card));
check("median is derived from the fixture",
  door.includes("summary.fmax_mhz_median") && door.includes(".toFixed(2)") && card.includes("{shownFmax}"));
check("utilization is derived from the fixture", door.includes(".toFixed(1)") && card.includes("{shownPct}") && card.includes('toLocaleString("en-US")'));
check("route count is derived from the fixture", card.includes("{routes}/{summary.seeds.length} seeds routed"));
check("reference card imports the versa summary", door.includes("fixtures/scp/versa-bitstream/summary.json"));

const hardcoded = ["53.62", "53.619", "5.6%", "5.58", "2447", "2,447", "43848", "43,848", "5/5"];
check("reference numbers are not hardcoded", hardcoded.every((token) => !door.includes(token)),
  hardcoded.filter((token) => door.includes(token)).join(", "));

const used = summary.seeds[0]?.trellis_comb.used ?? 0;
const avail = summary.seeds[0]?.trellis_comb.available ?? 0;
const routed = summary.seeds.filter((s) => s.exit_code === 0).length;
check("fixture median displays 53.62", summary.fmax_mhz_median.toFixed(2) === "53.62");
check("fixture utilization displays 5.6", avail > 0 && ((used / avail) * 100).toFixed(1) === "5.6");
check("fixture comb counts are 2447/43848", used === 2447 && avail === 43848);
check("fixture counts group as 2,447/43,848",
  used.toLocaleString("en-US") === "2,447" && avail.toLocaleString("en-US") === "43,848");
check("fixture routes are 5/5", routed === 5 && summary.seeds.length === 5);
check("fixture power is needs real board", summary.power === "needs real board");

const groupsText = read("src/lib/domains/groups.ts");
for (const href of ["/assess", "/workbench/compute-proof", "/workbench/reference-ledger"] as const) {
  check(`links ${href}`, door.includes(`href="${href}"`));
}
for (const href of roboticsRoutes) {
  const file = `src/app${href}/page.tsx`;
  check(`robotics page exists ${href}`, existsSync(join(root, file)));
}
const leaked = ["0.041", "0.027", "0.018", "0.159", "0.847", "0.1612", "delta_phi"];
check("front door does not copy robotics fixture metrics", leaked.every((token) => !front.includes(token) && !door.includes(token)));

const strip = read("src/components/LoopStrip.tsx");
const loopLib = read("src/lib/semiconductor/loop.ts");
const headings = [
  "Compute / Silicon",
  "Physical AI / Robotics",
  "Telemetry / Governance",
];

check("step names have no numbering",
  /<h1[^>]*>\s*Compute \/ Silicon\s*<\/h1>/.test(door)
  && LOOP_LAYERS.every((step, i) => step.heading === headings[i]));
check("homepage has no numbered loop component", !front.includes("<RecursiveLoop") && !front.includes('id="convergence-loop"'));
check("feed sentences stay in the README",
  FEEDS_NEXT.length === 3
  && LOOP_LAYERS.every((step, i) => step.feedsNext === FEEDS_NEXT[i])
  && FEEDS_NEXT.every((line) => readme.includes(line) && loopLib.includes(line)));
check("feed ids",
  LOOP_LAYERS.map((step) => step.feeds).join(",")
  === "silicon-evidence-to-robotics,robotics-evaluation-to-governance,governance-retention-to-next-run");
check("retention/baseline sentence",
  RETENTION_SENTENCE === "Qualifying results are retained and become the baseline for the next run."
  && readme.includes(RETENTION_SENTENCE)
  && loopLib.includes(RETENTION_SENTENCE)
  && front.includes("{RETENTION_SENTENCE}")
  && strip.includes("{RETENTION_SENTENCE}"));
const homeText = `${front}\n${door}`;
check("homepage has no convergence to emergence", !/convergence to emergence/i.test(homeText) && !/convergence to emergence/i.test(readme));
check("homepage has no arrow header",
  !homeText.includes("→ next baseline")
  && !/Compute \/ Silicon →/.test(homeText)
  && !/Physical AI \/ Robotics →/.test(homeText));
check("advantage limit is on the door and in the README",
  front.includes("{ADVANTAGE_LIMIT}") && readme.includes(ADVANTAGE_LIMIT) && strip.includes("{ADVANTAGE_LIMIT}"));

check("Medicare is in the dropdown", groupsText.includes('href: "/workbench/medicare"'));
check("medicare page still exists", existsSync(join(root, "src/app/workbench/medicare/page.tsx")));
check("front door has no separate Other workspaces link",
  !front.includes("Other workspaces")
  && front.includes("Compute / Silicon is first")
  && !front.includes("reached from the header selector")
  && !front.includes("stay in the domain selector")
  && !front.includes("stay in that selector"));

const robAt = front.indexOf("data-robotics-note");
const robEnd = front.indexOf("</p>", robAt);
const roboticsNote = robAt >= 0 && robEnd > robAt ? front.slice(robAt, robEnd) : "";
const roboticsText = visibleText(roboticsNote);
check("robotics copy has no digits unless fixture-derived and labeled synthetic",
  roboticsDigitsOk(roboticsNote, roboticsText),
  roboticsText.replace(/\s+/g, " ").trim());
check("robotics note is labeled synthetic", /synthetic/i.test(roboticsText));

const stripPages = [
  "src/app/assess/page.tsx",
  "src/app/journey/characterize/page.tsx",
  "src/app/journey/optimize/page.tsx",
  "src/app/journey/prove/page.tsx",
  "src/app/journey/deploy/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
];
for (const rel of stripPages) {
  const text = read(rel);
  check(`${rel} places this step in the loop`, text.includes("<LoopStrip") && text.includes('here="silicon"'));
}
check("loop strip has no other-domain terms", !forbidden.test(strip) && !forbidden.test(loopLib));
check("strip names where this step sits", strip.includes("Where this step sits"));

check("loop figures match the fixture",
  versa.shownFmax === summary.fmax_mhz_median.toFixed(2)
  && versa.shownPct === ((used / avail) * 100).toFixed(1)
  && versa.combUsedLabel === used.toLocaleString("en-US")
  && versa.combAvailLabel === avail.toLocaleString("en-US")
  && versa.routes === routed
  && versa.seeds === summary.seeds.length
  && versa.power === summary.power);
check("loop sources do not hardcode the reference numbers",
  hardcoded.every((token) => !strip.includes(token) && !loopLib.includes(token) && !front.includes(token)),
  hardcoded.filter((token) => strip.includes(token) || loopLib.includes(token) || front.includes(token)).join(", "));
check("derived figures render from the fixture",
  door.includes("{shownFmax}") && door.includes("{shownPct}") && front.includes("versa.power") && strip.includes("versa.power"));

const qualified = [frontDoor, silicon, ...loopSources, "README.md", ...journeyPages];
const unqualified: string[] = [];
for (const rel of qualified) {
  const text = read(rel);
  for (const m of text.matchAll(/physically validated/gi)) {
    const index = m.index ?? 0;
    const before = text.slice(Math.max(0, index - 16), index);
    if (!/not yet\s*$/i.test(before)) unqualified.push(`${rel}: …${before.replace(/\s+/g, " ")}physically validated`);
  }
}
check("no physically validated claim without Not yet", unqualified.length === 0, unqualified.join("\n"));

const honesty = [
  "Design rule. Nothing writes a bitstream measurement into a robotics policy.",
  "Design rule. A synthetic policy result does not open a commercial charge.",
  "Status: synthetic. No field metric.",
  "Next-run reuse of these fixtures is planned.",
  "Status: implemented for the Level 4 plant.",
  "Status: implemented, routed and simulated.",
  "Becoming the next place-and-route baseline is a design rule, not an automatic rewrite.",
  "Next-run reuse is planned.",
];
for (const line of honesty) check(`honesty label: ${line}`, front.includes(line));

const siliconMenu = [
  { label: "Semiconductor / FPGA (Core)", href: "/" },
  { label: "Workload assessment · Discover", href: "/assess" },
  { label: "Characterize", href: "/journey/characterize" },
  { label: "Optimize", href: "/journey/optimize" },
  { label: "Prove", href: "/journey/prove" },
  { label: "Deploy or hand off", href: "/journey/deploy" },
  { label: "Offer", href: "/workbench/offer" },
  { label: "Pilot", href: "/workbench/pilot" },
  { label: "Acquisition agent", href: "/workbench/acquisition" },
  { label: "Computational Improvement Proof", href: "/workbench/compute-proof" },
  { label: "Reference Data Ledger", href: "/workbench/reference-ledger" },
  { label: "Capability & Evidence Standard", href: "/workbench/capability-standard" },
  { label: "Universal Improvement Engine", href: "/workbench/universal-improvement" },
] as const;
const dropdownItems = DOMAIN_GROUPS.flatMap((g) => g.items);
const groupLabels = DOMAIN_GROUPS.map((g) => g.label);
check("Compute / Silicon is the first group, keeps the capability standard, and ends with the Universal Improvement Engine",
  groupLabels[0] === "Compute / Silicon"
  && DOMAIN_GROUPS[0]!.items.map((i) => `${i.label}|${i.href}`).join(" || ") === siliconMenu.map((i) => `${i.label}|${i.href}`).join(" || "));
check("dropdown group order",
  groupLabels[1] === "Physical AI / Robotics"
  && groupLabels[2] === "Telematics / Governance"
  && groupLabels[3] === "Medicare intelligence"
  && groupLabels.indexOf("Global Health Evidence") > 3
  && groupLabels.indexOf("AI / Computational workloads") > groupLabels.indexOf("Global Health Evidence")
  && !groupLabels.includes("ACA reference")
  && !groupLabels.includes("International healthcare"));

const restoredHrefs = [
  ...roboticsRoutes,
  "/workbench/autonomous",
  "/workbench/status",
  "/workbench/offer",
  "/workbench/pilot",
  "/workbench/journey",
  "/workbench/medicare",
  "/workbench/diagnostic",
  "/workbench/safety",
  "/workbench/global",
  "/workbench",
  "/workbench/marketplace",
  "/loop",
  "/workbench/loop",
  "/workbench/autonomous?roe_drive=1",
  "/workbench/engine",
  "/workbench/opportunity",
  "/workbench/execute",
  "/workbench/review",
  "/workbench/convert",
  "/workbench/flywheel",
  "/workbench/home#guided-run",
  "/workbench/acquisition",
  "/workbench/proof",
  "/workbench/result",
  "/workbench/history",
  "/workbench/conditions",
  "/workbench/contract",
  "/workbench/evidence",
];
const liveHrefs = new Set(dropdownItems.map((i) => i.href));
const missingFromMenu = restoredHrefs.filter((href) => !liveHrefs.has(href));
check("restored page routes are in the dropdown", missingFromMenu.length === 0, missingFromMenu.join(", "));
check("dropdown has no planned or empty href", dropdownItems.every((i) => i.planned !== true && i.href !== ""));
check("telemetry and proof API handlers are not menu links",
  !liveHrefs.has("/api/v1/telemetry") && !liveHrefs.has("/api/v1/proof"));

/** Restored pages, plus the API handlers that stay on disk and out of the menu. */
const restoredPages: { href: string; file: string }[] = [
  ...restoredHrefs.map((href) => {
    const path = href.split("?")[0]!.split("#")[0]!;
    return { href, file: `src/app${path}/page.tsx` };
  }),
  { href: "/api/v1/telemetry", file: "src/app/api/v1/telemetry/route.ts" },
  { href: "/api/v1/proof", file: "src/app/api/v1/proof/route.ts" },
];
const missingRestored = restoredPages.filter((row) => !existsSync(join(root, row.file)));
check("restored routes still exist", missingRestored.length === 0, missingRestored.map((row) => `${row.href} -> ${row.file}`).join("\n"));

const missingRoutes: string[] = [];
for (const item of dropdownItems) {
  const path = item.href.split("?")[0]!.split("#")[0]!;
  const file = path === "/" ? frontDoor : `src/app${path}/page.tsx`;
  if (!existsSync(join(root, file))) missingRoutes.push(`${item.href} -> ${file}`);
}
check("dropdown routes exist", missingRoutes.length === 0, missingRoutes.join("\n"));
check("status route is in the dropdown once", liveHrefs.has("/workbench/status") && dropdownItems.filter((i) => i.href === "/workbench/status").length === 1);
check("status page still exists", existsSync(join(root, "src/app/workbench/status/page.tsx")));

/** Whole-word "layer", any case. Internal hits that cannot be reworded go here with a reason. */
const LAYER_ALLOWLIST: Record<string, string> = {
  "src/lib/level4/roe-lookback.ts": "Two Esc-stack comments say layer. check-autonomous-recovery forbids any diff under src/lib/level4, so those comments stay.",
};
const layerWord = /\bLayer\b/i;
function walk(rel: string): string[] {
  const abs = join(root, rel);
  if (!statSync(abs).isDirectory()) return [rel];
  const out: string[] = [];
  for (const name of readdirSync(abs)) {
    const child = `${rel}/${name}`;
    if (statSync(join(root, child)).isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}
const layerHits: string[] = [];
for (const rel of [...walk("src/app"), ...walk("src/components"), ...walk("src/lib"), "README.md"]) {
  if (LAYER_ALLOWLIST[rel]) continue;
  read(rel).split("\n").forEach((line, i) => {
    if (layerWord.test(line)) layerHits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 180)}`);
  });
}
check("no whole-word Layer in user-facing surfaces", layerHits.length === 0, layerHits.join("\n"));
const headlinePhrase = /not the headline/i;
const headlineHits: string[] = [];
for (const rel of [...walk("src/app"), ...walk("src/components"), ...walk("src/lib"), "README.md"]) {
  read(rel).split("\n").forEach((line, i) => {
    if (headlinePhrase.test(line)) headlineHits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 180)}`);
  });
}
check("no 'not the headline' in user-facing surfaces", headlineHits.length === 0, headlineHits.join("\n"));

if (failed) process.exit(1);
console.log(`PASS check-semiconductor-nav (${n} checks)`);
