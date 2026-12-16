/** TEST ONLY. Silicon Proof-to-Pilot copy stays on the shared commercial module.
 * The offer page has no robotics reliability language. The pilot page has no misdiagnosis language.
 * The five customer stages and the hypothesis price label stay on the commercial pages.
 * On the pilot page, that Silicon intake is above the "Current engine evidence" heading.
 * External confirmation and "Declare the problem", when kept, are below that heading.
 * No production route imports 4D-SCP. No network, no writes.
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-proof-to-pilot.ts
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import summary from "../fixtures/scp/versa-bitstream/summary.json";
import { DOMAIN_GROUPS } from "../src/lib/domains/groups";
import { JOURNEY_STEPS } from "../src/lib/journey";
import {
  ARCHITECTURE,
  COMMERCIAL_PRICES,
  CUSTOMER_STAGES,
  ENGINE_LEAD,
  OFFER_FLOW,
  PRICE_HYPOTHESIS_LABEL,
  THIRTY_DAY_PATH,
  WIRING_STATUS,
  WIRING_STATUS_CLOSE,
  WIRING_STATUS_CONDITIONS,
  WIRING_STATUS_LEAD,
  versaReferenceCard,
} from "../src/lib/commercial/proof-to-pilot";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const offer = "src/app/workbench/offer/page.tsx";
const pilot = "src/app/workbench/pilot/page.tsx";
const compute = "src/app/workbench/compute-proof/page.tsx";
const door = "src/components/SemiconductorDoor.tsx";
const home = "src/app/page.tsx";
const shared = "src/components/ProofToPilot.tsx";
const modulePath = "src/lib/commercial/proof-to-pilot.ts";

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const offerText = read(offer);
const pilotText = read(pilot);
const computeText = read(compute);
const doorText = read(door);
const homeText = read(home);
const sharedText = read(shared);
const readme = read("README.md");

const roboticsReliability = /\b(robot(?:ic|ics)?|long-horizon|task reliability)\b/i;
check("offer page has no robotics reliability language", !roboticsReliability.test(offerText));
check("shared commercial copy has no robotics reliability language",
  !roboticsReliability.test(sharedText) && !roboticsReliability.test(read(modulePath)));

check("pilot page has no misdiagnosis language", !/misdiagnos/i.test(pilotText));
check("shared commercial copy has no misdiagnosis language",
  !/misdiagnos/i.test(sharedText) && !/misdiagnos/i.test(read(modulePath)));

const expectedStages = [
  ["Discover", "Customer submits a workload and desired improvement.", "/assess"],
  ["Characterize", "Capture baseline, constraints, and correctness requirements.", "/journey/characterize"],
  ["Optimize", "Test candidate computational strategies.", "/journey/optimize"],
  ["Prove", "Produce reproducible performance and correctness evidence.", "/journey/prove"],
  ["Deploy / License", "Convert accepted evidence into a paid pilot or enterprise agreement.", "/journey/deploy"],
] as const;
check("five customer stages",
  CUSTOMER_STAGES.length === expectedStages.length
  && CUSTOMER_STAGES.every((stage, i) =>
    stage.name === expectedStages[i]![0]
    && stage.summary === expectedStages[i]![1]
    && stage.href === expectedStages[i]![2]));
for (const stage of CUSTOMER_STAGES) {
  const file = stage.href === "/assess" ? "src/app/assess/page.tsx" : `src/app${stage.href}/page.tsx`;
  check(`stage route exists ${stage.href}`, existsSync(join(root, file)));
  check(`README states stage ${stage.name}`, readme.includes(stage.name) && readme.includes(stage.summary));
}
check("customer journey renders the shared stages", sharedText.includes("CUSTOMER_STAGES.map"));
for (const rel of [offer, pilot, compute, door]) {
  check(`${rel} shows the five stages`, read(rel).includes("<CustomerJourney"));
}
check("homepage renders the Compute / Silicon door", homeText.includes("<SemiconductorDoor"));

check("hypothesis price label",
  PRICE_HYPOTHESIS_LABEL === "PROPOSED TEST PRICES / HYPOTHESIS, NOT ESTABLISHED RATES");
const expectedPrices = [
  ["Workload assessment", "free qualification"],
  ["Focused optimization proof", "$500-$1,500"],
  ["Paid engineering pilot", "$2,500-$5,000"],
  ["Enterprise licensing", "negotiated"],
] as const;
check("hypothesis prices",
  COMMERCIAL_PRICES.length === expectedPrices.length
  && COMMERCIAL_PRICES.every((row, i) => row.name === expectedPrices[i]![0] && row.terms === expectedPrices[i]![1]));
check("price component prints the hypothesis label", sharedText.includes("{PRICE_HYPOTHESIS_LABEL}"));
check("offer page shows the hypothesis prices", offerText.includes("<CommercialModel"));
check("pilot page shows the hypothesis prices", pilotText.includes("<CommercialModel"));
check("README states the hypothesis price label", readme.includes(PRICE_HYPOTHESIS_LABEL));
for (const row of COMMERCIAL_PRICES) {
  check(`README states price ${row.name}`, readme.includes(row.name) && readme.includes(row.terms));
}

const expectedFlow = [
  "The customer declares a computational workload.",
  "Aethel Node establishes a baseline.",
  "The system measures improvement.",
  "The customer receives an evidence package.",
] as const;
check("workload offer flow", OFFER_FLOW.join("\n") === expectedFlow.join("\n"));
check("offer page shows the workload flow", offerText.includes("<OfferFlow"));
check("pilot page shows the 30-day path",
  pilotText.includes("<ThirtyDayPath")
  && THIRTY_DAY_PATH.map((step) => step.name).join(" > ") === "Assessment > Baseline > Measured proof > Paid pilot or licensing offer");

const expectedArchitecture = [
  ["Aethel Node", "Proprietary optimization engine, execution engine, and evidence-retention system (core IP)."],
  ["4D-SCP", "Computational and state-compression technology. Unwired from production routes. Synthetic and fixture data only."],
  ["Shiyan DAP", "Product and demonstration environment."],
  ["Compute / Silicon", "First market-facing commercial application."],
  ["Proof-to-Pilot", "Mechanism for acquiring paying customers."],
] as const;
check("business architecture",
  ARCHITECTURE.length === expectedArchitecture.length
  && ARCHITECTURE.every((row, i) => row.name === expectedArchitecture[i]![0] && row.statement === expectedArchitecture[i]![1]));
check("engine lead",
  ENGINE_LEAD === "Aethel Node is the underlying proprietary engine. Compute / Silicon is the first commercial product through which its value is proved.");
check("architecture component prints the lead and the five parts",
  sharedText.includes("{ENGINE_LEAD}") && sharedText.includes("ARCHITECTURE.map"));
check("door states the business architecture", doorText.includes("<BusinessArchitecture"));
check("offer states the business architecture", offerText.includes("<BusinessArchitecture"));
check("pilot states the business architecture", pilotText.includes("<BusinessArchitecture"));
check("compute-proof states the business architecture", computeText.includes("<BusinessArchitecture"));
check("homepage metadata states the engine lead", homeText.includes("ENGINE_LEAD"));
check("README states the engine lead", readme.includes(ENGINE_LEAD));
for (const row of ARCHITECTURE) {
  check(`README states ${row.name}`, readme.includes(row.statement));
}

const card = versaReferenceCard(summary);
check("reference card median displays 53.62", card.shownFmax === "53.62");
check("reference card utilization displays 5.6", card.shownPct === "5.6");
check("reference card routes are 5/5", card.routes === 5 && card.seeds === 5);
check("reference card power is needs real board", card.power === "needs real board");
check("compute-proof reuses the derived reference card",
  computeText.includes("versaReferenceCard")
  && computeText.includes("{card.shownFmax}")
  && computeText.includes("{card.routes}/{card.seeds} seeds routed")
  && computeText.includes("bit-exact")
  && computeText.includes("bitstream ready, awaiting physical board")
  && /Power:\s*\{card\.power\}\./.test(computeText));

const siliconGroup = DOMAIN_GROUPS[0];
check("Compute / Silicon stays the first dropdown group, keeps the capability standard, and ends with the Universal Improvement Engine",
  siliconGroup?.label === "Compute / Silicon"
  && siliconGroup.items.length === 13
  && siliconGroup.items[11]?.href === "/workbench/capability-standard"
  && siliconGroup.items[12]?.href === "/workbench/universal-improvement"
  && siliconGroup.items[12]?.label === "Universal Improvement Engine"
  // UI/UX PR 1: the owner moved Offer, Pilot and Acquisition agent into Compute / Silicon (see "docs/uiux-pr1-front-page-nav.md").
  && siliconGroup.items.every((item) => !item.href.startsWith("/workbench/robotics")));

const legacyOfferHeadings = ["Live telemetry", "Drift review", "Automated proof", "Live middleware", "Auto proof", "Stream harness"];
for (const heading of legacyOfferHeadings) {
  check(`offer page does not render ${heading}`, !offerText.includes(heading));
}
check("offer page still shows the evidence package and platform contract",
  offerText.includes("Evidence package") && offerText.includes("Platform contract"));

/** Source order of the pilot page, with the shared blocks expanded to the sentences they render. */
function pilotReadingOrder(page: string): string {
  return page
    .replace(/<BusinessArchitecture\s*\/>/g, `Business architecture\n${ENGINE_LEAD}`)
    .replace(/<CustomerJourney\s*\/>/g, CUSTOMER_STAGES.map((stage) => stage.name).join("\n"))
    .replace(/<CommercialModel\s*\/>/g, PRICE_HYPOTHESIS_LABEL)
    .replace(/<ExternalConfirmation\b[^>]*\/>/g, "External confirmation")
    .replace(/<JourneyNote\b[^>]*\/>/g, JOURNEY_STEPS.map((step) => `${step.step}. ${step.name}`).join(" → "))
    .replace(/<WiringStatus\s*\/>/g, `Wiring status\n${WIRING_STATUS}`);
}

const publishedWiringStatus = "4D-SCP is the computational and state-compression technology. It remains unwired from production routes. All 4D-SCP results are synthetic and fixture data only. The production core is the Level 4 plant plus the M1–M5 4D state-compression engine. 4D-SCP will stay unwired until at least one of the following is true: (1) a physical ECP5 Versa board run has produced a signed, bit-exact receipt that matches the software golden model, (2) a paying pilot customer explicitly requests the 4D-SCP path under the current evidence boundary, or (3) it is offered as an optional, default-off codec behind a clear feature flag. Power remains “needs real board.” No PHI. No clinical claims. Level 4 plant untouched.";
check("wiring status constant is the published paragraph", WIRING_STATUS === publishedWiringStatus);
check("wiring status list keeps the three conditions",
  `${WIRING_STATUS_LEAD} (1) ${WIRING_STATUS_CONDITIONS[0]}, (2) ${WIRING_STATUS_CONDITIONS[1]}, or (3) ${WIRING_STATUS_CONDITIONS[2]}. ${WIRING_STATUS_CLOSE}` === WIRING_STATUS);
check("README contains Wiring status", readme.includes("Wiring status"));

const pilotOrder = pilotReadingOrder(pilotText);
const engineHeading = "Current engine evidence";
const engineAt = pilotOrder.indexOf(engineHeading);
check("Current engine evidence heading exists", engineAt >= 0);
const beforeEngine = engineAt >= 0 ? pilotOrder.slice(0, engineAt) : "";
const afterEngine = engineAt >= 0 ? pilotOrder.slice(engineAt + engineHeading.length) : "";
check("Wiring status on the pilot page above Current engine evidence",
  beforeEngine.includes("Wiring status") && beforeEngine.includes(WIRING_STATUS));
check("Wiring status on compute-proof near the reference card",
  (() => {
    const shown = computeText.replace(/<WiringStatus\s*\/>/g, `Wiring status\n${WIRING_STATUS}`);
    const cardAt = shown.indexOf("Reference card");
    const wiringAt = shown.indexOf(WIRING_STATUS);
    return cardAt >= 0 && wiringAt > cardAt;
  })());
check("Silicon title before Current engine evidence", beforeEngine.includes("30-day Silicon Proof-to-Pilot"));
check("architecture before Current engine evidence", beforeEngine.includes("Business architecture") && beforeEngine.includes(ENGINE_LEAD));
check("five stages before Current engine evidence", CUSTOMER_STAGES.every((stage) => beforeEngine.includes(stage.name)));
check("hypothesis label before Current engine evidence", beforeEngine.includes(PRICE_HYPOTHESIS_LABEL));
if (pilotOrder.includes("External confirmation")) {
  check("External confirmation after Current engine evidence",
    afterEngine.includes("External confirmation") && !beforeEngine.includes("External confirmation"));
}
if (pilotOrder.includes("Declare the problem")) {
  check("Declare the problem after Current engine evidence",
    afterEngine.includes("Declare the problem") && !beforeEngine.includes("Declare the problem"));
}
check("no Φ, Self(), or e < 0.16 before Current engine evidence",
  engineAt >= 0
  && !beforeEngine.includes("Φ")
  && !beforeEngine.includes("Self(")
  && !/e\s*(?:<|&lt;)\s*0\.16/.test(beforeEngine));
check("internal engine metric is labeled under Current engine evidence",
  afterEngine.includes("Internal engine metric, not a customer silicon metric")
  && afterEngine.includes("Customer silicon metric"));

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) walk(abs, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(abs);
  }
}

function specifiers(text: string): string[] {
  const specs: string[] = [];
  const patterns = [
    /\b(?:import|export)\s[\s\S]*?\bfrom\s+["']([^"']+)["']/g,
    /\bimport\s+["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      if (m[1]) specs.push(m[1]);
    }
  }
  return specs;
}

function forbidden(fileAbs: string, spec: string): boolean {
  const norm = spec.replaceAll("\\", "/");
  if (norm.includes("hw/scp4d")) return true;
  if (/(^|\/)src\/scp(\/|$)/.test(norm)) return true;
  if (norm === "@/scp" || norm.startsWith("@/scp/")) return true;
  if (/(^|\/)scp4d(\/|$)/.test(norm)) return true;
  let abs: string | null = null;
  if (norm.startsWith("@/")) abs = resolve(root, "src", norm.slice(2));
  else if (norm.startsWith(".")) abs = resolve(dirname(fileAbs), norm);
  if (!abs) return false;
  const rel = relative(root, abs).split(sep).join("/");
  return rel === "src/scp" || rel.startsWith("src/scp/")
    || rel === "hw/scp4d" || rel.startsWith("hw/scp4d/")
    || /(^|\/)scp4d(\/|$)/.test(rel);
}

const routeFiles: string[] = [];
walk(join(root, "src/app"), routeFiles);
const hits: string[] = [];
for (const abs of routeFiles) {
  const text = readFileSync(abs, "utf8");
  for (const spec of specifiers(text)) {
    if (forbidden(abs, spec)) hits.push(`${relative(root, abs).split(sep).join("/")} imports ${spec}`);
  }
}
check("4D-SCP is not imported by any production route", hits.length === 0, hits.join("; "));

if (failed) process.exit(1);
console.log(`PASS check-proof-to-pilot (${n} checks)`);
