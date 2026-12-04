/**
 * Customer savings evidence stays tied to the frozen fixtures.
 * Run: npm run check:customer-savings
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AcquisitionGateAudit, CustomerSavingsPointer } from "../src/components/capability/AcquisitionGateAudit";
import { CustomerSavingsSection } from "../src/components/capability/CustomerSavingsSection";
import { auditAcquisitionGate, CUSTOMER_SAVINGS_HREF, CUSTOMER_SAVINGS_SUMMARY, CUSTOMER_SAVINGS_TITLE } from "../src/lib/capability/acquisition-gate-audit";
import { buildCustomerSavings, formatFixtureNumber, PNR_LABEL, PROXY_LABEL, readVirtualSiliconMilestone } from "../src/lib/capability/customer-savings";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

type Arm = {
  id?: string;
  arm?: string;
  label?: string;
  opsPerVerifiedOutcome?: number;
  computationsAvoided?: number;
  scpStubLabel?: string | null;
  economic?: { label?: string; estimatedCostPerVerifiedOutcome?: number; softwareOpUnitCost?: number; memoryOpUnitCost?: number };
  correctness?: { verifiedOutcomes?: number; totalTasks?: number };
  aggregate?: { opsPerVerifiedOutcome?: number; computationsAvoided?: number; verifiedOutcomes?: number; edgeNodeOps?: number };
};

type Group = {
  id?: string;
  label?: string;
  verdict?: string;
  miss_rate_fraction?: string;
  leverageGvsB?: number;
  computationsAvoided_B?: number;
  computationsAvoided_G?: number;
  computationsAvoided_delta_G_minus_B?: number;
  arms?: Arm[];
};

function load(rel: string): Record<string, unknown> {
  return JSON.parse(read(rel)) as Record<string, unknown>;
}

function arm(group: Group, id: string): Arm {
  const found = group.arms?.find((item) => item.id === id || item.arm === id);
  if (!found) throw new Error(`missing arm ${id}`);
  return found;
}

function ops(item: Arm): number {
  const value = item.aggregate?.opsPerVerifiedOutcome ?? item.opsPerVerifiedOutcome;
  if (typeof value !== "number") throw new Error("ops per verified outcome missing");
  return value;
}

function avoided(item: Arm): number {
  const value = item.aggregate?.computationsAvoided ?? item.computationsAvoided;
  if (typeof value !== "number") throw new Error("computationsAvoided missing");
  return value;
}

function verified(item: Arm): number {
  const value = item.correctness?.verifiedOutcomes ?? item.aggregate?.verifiedOutcomes;
  if (typeof value !== "number") throw new Error("verified outcomes missing");
  return value;
}

const v01 = load("fixtures/capability/virtual-silicon-v0.1.json");
const v02 = load("fixtures/capability/virtual-silicon-v0.2.json") as Group & { milestone?: string; economic_proxy?: unknown };
const v03 = load("fixtures/capability/virtual-silicon-v0.3.json") as Group & {
  milestone?: string;
  bins?: Group[];
  economic_proxy?: { label?: string; softwareOpUnitCost?: number; memoryOpUnitCost?: number };
  power?: string;
  hardware_translation_gate?: {
    disclosure?: string;
    power?: string;
    physical_chip_claim?: boolean;
    target?: { device?: string };
    place_and_route?: { lut_trellis_comb?: number; ff_trellis_ff?: number; bram_dp16kd?: number; fmax_mhz?: number; chosen_seed?: number };
  };
};
const v03rtl = load("fixtures/capability/virtual-silicon-v0.3-rtl.json") as {
  place_and_route?: { lut_trellis_comb?: number; ff_trellis_ff?: number; bram_dp16kd?: number; fmax_mhz?: number; chosen_seed?: number };
};
const v04 = load("fixtures/capability/virtual-silicon-v0.4.json") as Group & { milestone?: string; clusters?: Group[] };
const v05 = load("fixtures/capability/virtual-silicon-v0.5.json") as Group & {
  milestone?: string;
  topology_id?: string;
  edge_nodes?: unknown[];
  economic_proxy?: unknown;
};

const report = buildCustomerSavings();
const audit = auditAcquisitionGate();
const html = renderToStaticMarkup(createElement(CustomerSavingsSection));
const pointerHtml = renderToStaticMarkup(createElement(CustomerSavingsPointer));
const auditHtml = renderToStaticMarkup(createElement(AcquisitionGateAudit));

const expected = [
  { milestone: "V0.2", scope: "64 tasks", saved: 1152, source: "fixture" as const, opsB: 132.25, opsG: 122.5, lev: 1.079591836735, avoidedB: 10992, avoidedG: 12144, verified: 64 },
  { milestone: "V0.3", scope: "low 16/128", saved: 1152, source: "derived from fixture data" as const, opsB: 101.125, opsG: 96.25, lev: 1.050649350649, avoidedB: 25648, avoidedG: 26800, verified: 128 },
  { milestone: "V0.3", scope: "medium 16/48", saved: 1152, source: "derived from fixture data" as const, opsB: 153, opsG: 140, lev: 1.092857142857, avoidedB: 7328, avoidedG: 8480, verified: 48 },
  { milestone: "V0.3", scope: "high 16/24", saved: 1152, source: "derived from fixture data" as const, opsB: 236, opsG: 210, lev: 1.12380952381, avoidedB: 1832, avoidedG: 2984, verified: 24 },
  { milestone: "V0.4", scope: "two-cell", saved: 2304, source: "fixture" as const, opsB: 251.5, opsG: 232, lev: 1.084051724138, avoidedB: 23136, avoidedG: 25440, verified: 64 },
  { milestone: "V0.4", scope: "four-cell", saved: 4608, source: "fixture" as const, opsB: 424, opsG: 385, lev: 1.101298701299, avoidedB: 45120, avoidedG: 49728, verified: 64 },
  { milestone: "V0.5", scope: "four-cell-plus-edge-nodes", saved: 4608, source: "fixture" as const, opsB: 437.5, opsG: 398.5, lev: 1.097867001255, avoidedB: 45120, avoidedG: 49728, verified: 64 },
];

check("seven MET rows are shown", report.rows.length === expected.length, String(report.rows.length));
check("V0.1 is not a savings row", report.rows.every((row) => row.milestone !== "V0.1"));
check("V0.5 fixture is present and MET", existsSync(join(root, "fixtures/capability/virtual-silicon-v0.5.json")) && report.rows.some((row) => row.milestone === "V0.5" && row.verdict === "MET"));
check("V0.5 is not listed as omitted", report.omitted.every((item) => item.milestone !== "V0.5"));

const groups: { milestone: string; scope: string; group: Group }[] = [
  { milestone: "V0.2", scope: "64 tasks", group: v02 },
];
for (const bin of v03.bins ?? []) groups.push({ milestone: "V0.3", scope: `${bin.label} ${bin.miss_rate_fraction}`, group: bin });
for (const cluster of v04.clusters ?? []) groups.push({ milestone: "V0.4", scope: String(cluster.id), group: cluster });
groups.push({ milestone: "V0.5", scope: String(v05.topology_id), group: v05 });

check("fixture groups match the expected rows", groups.length === expected.length);
for (let i = 0; i < expected.length; i += 1) {
  const want = expected[i]!;
  const fromFixture = groups[i];
  const row = report.rows[i];
  const group = fromFixture?.group;
  const b = group ? arm(group, "B") : undefined;
  const g = group ? arm(group, "G") : undefined;
  const savedFromCounts = b && g ? avoided(g) - avoided(b) : Number.NaN;
  check(`${want.milestone} ${want.scope} matches the fixture`,
    fromFixture?.milestone === want.milestone
    && fromFixture.scope === want.scope
    && group?.verdict === "MET"
    && group.leverageGvsB === want.lev
    && b !== undefined
    && g !== undefined
    && ops(b) === want.opsB
    && ops(g) === want.opsG
    && avoided(b) === want.avoidedB
    && avoided(g) === want.avoidedG
    && verified(b) === want.verified
    && verified(g) === want.verified
    && savedFromCounts === want.saved
    && (want.source === "fixture"
      ? group.computationsAvoided_delta_G_minus_B === want.saved
      : group.computationsAvoided_delta_G_minus_B === undefined));
  check(`${want.milestone} ${want.scope} report copies the fixture`,
    row?.milestone === want.milestone
    && row.scope === want.scope
    && row.verdict === "MET"
    && row.operationsSaved === want.saved
    && row.operationsSavedSource === want.source
    && row.opsPerVerifiedOutcomeB === want.opsB
    && row.opsPerVerifiedOutcomeG === want.opsG
    && row.leverageGvsB === want.lev
    && row.computationsAvoidedB === want.avoidedB
    && row.computationsAvoidedG === want.avoidedG
    && row.verifiedOutcomes === want.verified
    && row.fixturePath.startsWith("fixtures/capability/virtual-silicon-"));
}

check("V0.2, V0.4, and V0.5 have no economic proxy column",
  report.rows.filter((row) => row.milestone !== "V0.3").every((row) => row.proxy === null)
  && v02.economic_proxy === undefined
  && v05.economic_proxy === undefined);
const v05EdgeB = arm(v05, "B").aggregate?.edgeNodeOps;
const v05EdgeG = arm(v05, "G").aggregate?.edgeNodeOps;
const mappedV05 = readVirtualSiliconMilestone("V0.5", v05 as unknown as Record<string, unknown>, "fixtures/capability/virtual-silicon-v0.5.json");
check("V0.5 frozen field map reads the committed fixture",
  mappedV05.kind === "savings"
  && mappedV05.row.operationsSaved === 4608
  && mappedV05.row.opsPerVerifiedOutcomeB === 437.5
  && mappedV05.row.opsPerVerifiedOutcomeG === 398.5
  && mappedV05.row.leverageGvsB === 1.097867001255
  && mappedV05.row.edgeNodeNote?.includes("edgeNodeOps 864") === true);
const unknownMilestone = readVirtualSiliconMilestone("V0.6", {
  verdict: "MET",
  leverageGvsB: 99,
  computationsAvoided_delta_G_minus_B: 12345,
  arms: [],
}, "fixtures/capability/virtual-silicon-v0.6.json");
const unknownText = unknownMilestone.kind === "insufficient"
  ? `${unknownMilestone.item.milestone} is ${unknownMilestone.item.verdict}. ${unknownMilestone.item.reason}`
  : "";
check("a milestone with no field map is INSUFFICIENT_EVIDENCE and does not throw",
  unknownMilestone.kind === "insufficient"
  && unknownMilestone.item.verdict === "INSUFFICIENT_EVIDENCE"
  && unknownText.includes("INSUFFICIENT_EVIDENCE")
  && unknownText.includes("no frozen field map")
  && !unknownText.includes("99")
  && !unknownText.includes("12345")
  && report.rows.every((row) => row.milestone !== "V0.6")
  && report.unmapped.every((item) => item.verdict === "INSUFFICIENT_EVIDENCE"));
check("V0.5 edge nodes add the same cost to both arms",
  Array.isArray(v05.edge_nodes)
  && v05.edge_nodes.length === 4
  && v05EdgeB === 864
  && v05EdgeG === 864
  && v05EdgeB === v05EdgeG
  && report.rows.find((row) => row.milestone === "V0.5")?.edgeNodeNote === "The 4 edge nodes add the same fixed cost to both arms: edgeNodeOps 864 on Arm B and edgeNodeOps 864 on Arm G.");
check("V0.3 proxy uses the fixture label and weights",
  v03.economic_proxy?.label === PROXY_LABEL
  && v03.economic_proxy.softwareOpUnitCost === 1
  && v03.economic_proxy.memoryOpUnitCost === 2
  && report.proxyLabel === PROXY_LABEL
  && report.proxyUnits.softwareOpUnitCost === 1
  && report.proxyUnits.memoryOpUnitCost === 2);

const proxyExpected: Record<string, { baseline: number; B: number; G: number }> = {
  "low 16/128": { baseline: 289, B: 151.125, G: 146.25 },
  "medium 16/48": { baseline: 289, B: 206.333333333333, G: 193.333333333333 },
  "high 16/24": { baseline: 289, B: 294.666666666667, G: 268.666666666667 },
};
for (const [scope, costs] of Object.entries(proxyExpected)) {
  const row = report.rows.find((item) => item.milestone === "V0.3" && item.scope === scope);
  const bin = v03.bins?.find((item) => `${item.label} ${item.miss_rate_fraction}` === scope);
  const cost = (id: string) => bin ? arm(bin, id).economic?.estimatedCostPerVerifiedOutcome : undefined;
  check(`V0.3 ${scope} proxy comes from the fixture`,
    row?.proxy?.length === 3
    && row.proxy.every((item) => item.label.length > 0)
    && row.proxy.find((item) => item.id === "baseline")?.estimatedCostPerVerifiedOutcome === costs.baseline
    && row.proxy.find((item) => item.id === "B")?.estimatedCostPerVerifiedOutcome === costs.B
    && row.proxy.find((item) => item.id === "G")?.estimatedCostPerVerifiedOutcome === costs.G
    && cost("baseline") === costs.baseline
    && cost("B") === costs.B
    && cost("G") === costs.G
    && bin?.arms?.every((item) => item.economic?.label === PROXY_LABEL) === true);
}

const place = v03.hardware_translation_gate?.place_and_route;
const rtl = v03rtl.place_and_route;
check("V0.3 place-and-route numbers match both fixtures",
  place?.lut_trellis_comb === 328
  && place.ff_trellis_ff === 136
  && place.bram_dp16kd === 0
  && place.fmax_mhz === 123.31976318359375
  && place.chosen_seed === 4
  && rtl?.lut_trellis_comb === place.lut_trellis_comb
  && rtl.ff_trellis_ff === place.ff_trellis_ff
  && rtl.bram_dp16kd === place.bram_dp16kd
  && rtl.fmax_mhz === place.fmax_mhz
  && rtl.chosen_seed === place.chosen_seed
  && report.hardware.lutTrellisComb === 328
  && report.hardware.ffTrellisFf === 136
  && report.hardware.bramDp16kd === 0
  && report.hardware.fmaxMhz === 123.31976318359375
  && report.hardware.chosenSeed === 4
  && report.hardware.device === "LFE5UM-45F"
  && report.hardware.label === PNR_LABEL
  && v03.hardware_translation_gate?.disclosure === "software simulation + place-and-route estimate only; power needs real board; not a physical chip claim."
  && report.hardware.disclosure === v03.hardware_translation_gate?.disclosure
  && v03.power === "needs real board"
  && v03.hardware_translation_gate?.physical_chip_claim === false);

check("V0.1 stays NOT MET and is not savings",
  v01.verdict === "NOT MET"
  && v01.leverageFvsB === 0.965073529412
  && report.notSavings.some((item) => item.milestone === "V0.1" && item.verdict === "NOT MET" && item.leverage === 0.965073529412));

const gateLabels = [
  "Non-synthetic source observations",
  "Reproducible improvement against a declared baseline",
  "Independent review",
  "Measured customer outcome",
  "Owner authorization",
];
check("acquisition gate stays LOCKED at 0 of 5",
  audit.line === "LOCKED, 0 of 5"
  && audit.status === "LOCKED"
  && audit.met === 0
  && audit.of === 5
  && audit.conditions.length === 5
  && audit.conditions.every((item) => item.met === false && item.why.length > 40)
  && audit.conditions.map((item) => item.label).join("|") === gateLabels.join("|"));
check("gate audit names why simulated savings do not count",
  audit.conditions.find((item) => item.key === "measured_customer_outcome")?.why.includes("not a measured customer outcome") === true
  && audit.conditions.find((item) => item.key === "measured_customer_outcome")?.why.includes("not customer revenue") === true
  && audit.conditions.find((item) => item.key === "reproducible_improvement")?.why.includes("does not meet it") === true);

function shown(markup: string, text: string): boolean {
  const escaped = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return markup.includes(escaped);
}

const shownNumbers = [
  ...expected.flatMap((row) => [row.saved, row.opsB, row.opsG, row.lev, row.avoidedB, row.avoidedG, row.verified]),
  ...Object.values(proxyExpected).flatMap((costs) => [costs.baseline, costs.B, costs.G]),
  328,
  136,
  0,
  123.31976318359375,
  1,
  2,
  0.965073529412,
];
check("rendered section shows every fixture number", shownNumbers.every((value) => html.includes(formatFixtureNumber(value))));
check("rendered section shows the required statements",
  shown(html, CUSTOMER_SAVINGS_TITLE)
  && html.includes(PROXY_LABEL)
  && html.includes(PNR_LABEL)
  && html.includes("Power needs real board.")
  && html.includes("No live customer billing is claimed.")
  && html.includes("Not a physical chip claim.")
  && html.includes("No PHI. No clinical claims.")
  && html.includes("4D-SCP STUB")
  && html.includes("not the RTL 4D-SCP hardware")
  && html.includes("4D-SCP stays unwired.")
  && html.includes("PROPOSED and NOT YET IMPLEMENTED")
  && html.includes("needs real board")
  && html.includes("These ratios are counted software operations. They are not a device speedup.")
  && html.includes("No byte, energy, or bandwidth saving is claimed.")
  && html.includes("derived from fixture data")
  && html.includes("computationsAvoided_delta_G_minus_B")
  && html.includes("This milestone is not reported as savings.")
  && html.includes("The 4 edge nodes add the same fixed cost to both arms: edgeNodeOps 864 on Arm B and edgeNodeOps 864 on Arm G.")
  && html.includes("1.097867001255")
  && html.includes("LOCKED, 0 of 5"));
check("rendered gate audit matches the 0 of 5 result",
  auditHtml.includes("LOCKED, 0 of 5")
  && auditHtml.includes('data-gate-met="0"')
  && auditHtml.includes('data-gate-of="5"')
  && auditHtml.includes('data-gate-status="LOCKED"')
  && gateLabels.every((label) => auditHtml.includes(label) && html.includes(label)));
check("commercial pointer names the section",
  pointerHtml.includes(CUSTOMER_SAVINGS_HREF)
  && shown(pointerHtml, CUSTOMER_SAVINGS_TITLE)
  && pointerHtml.includes(CUSTOMER_SAVINGS_SUMMARY));

const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const surfaces = [
  "src/lib/capability/customer-savings.ts",
  "src/lib/capability/acquisition-gate-audit.ts",
  "src/components/capability/CustomerSavingsSection.tsx",
  "src/components/capability/AcquisitionGateAudit.tsx",
  "src/app/workbench/virtual-silicon/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  "src/app/workbench/acquisition/page.tsx",
  "src/app/workbench/opportunity/page.tsx",
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
if (tierWord.test(html) || tierWord.test(pointerHtml) || tierWord.test(auditHtml)) tierHits.push("rendered html");
check("forbidden tier word is absent", tierHits.length === 0, tierHits.join(", "));

const newCopy = [
  "src/lib/capability/customer-savings.ts",
  "src/lib/capability/acquisition-gate-audit.ts",
  "src/components/capability/CustomerSavingsSection.tsx",
  "src/components/capability/AcquisitionGateAudit.tsx",
].map(read).join("\n") + html + pointerHtml + auditHtml;
const withoutDisclaimer = newCopy.replaceAll("No PHI. No clinical claims.", "");
check("no clinical claim and no PHI payload", !/clinical/i.test(withoutDisclaimer) && !/\bPHI\b/.test(withoutDisclaimer));
const savingsSectionSources = [
  "src/lib/capability/customer-savings.ts",
  "src/components/capability/CustomerSavingsSection.tsx",
];
const v06Unmapped = report.unmapped.find((item) => item.milestone === "V0.6");
check("no V0.6 result is displayed",
  !savingsSectionSources.some((rel) => read(rel).includes("V0.6"))
  && !html.includes('data-savings-row="V0.6')
  && !html.includes('data-not-savings-milestone="V0.6"')
  && v06Unmapped?.verdict === "INSUFFICIENT_EVIDENCE"
  && html.includes('data-unmapped-milestone="V0.6"')
  && html.includes("V0.6 is INSUFFICIENT_EVIDENCE")
  && html.includes("No savings numbers are shown."));
check("no live billing or physical-chip claim is made",
  html.includes("No live customer billing is claimed.")
  && html.includes("Not a physical chip claim.")
  && !/measured power|watts/i.test(html));

const literalBan = [
  "1.079591836735",
  "1.050649350649",
  "1.092857142857",
  "1.12380952381",
  "1.084051724138",
  "1.101298701299",
  "1.097867001255",
  "123.31976318359375",
  "206.333333333333",
];
const displaySources = [
  "src/lib/capability/customer-savings.ts",
  "src/components/capability/CustomerSavingsSection.tsx",
  "src/components/capability/AcquisitionGateAudit.tsx",
];
const handTyped = literalBan.flatMap((token) => displaySources.filter((rel) => read(rel).includes(token)).map((rel) => `${rel} contains ${token}`));
check("displayed milestone numbers are not hand-typed in the view", handTyped.length === 0, handTyped.join(", "));

const virtualSilicon = read("src/app/workbench/virtual-silicon/page.tsx");
const computeProof = read("src/app/workbench/compute-proof/page.tsx");
const acquisition = read("src/app/workbench/acquisition/page.tsx");
const opportunity = read("src/app/workbench/opportunity/page.tsx");
check("virtual silicon page mounts the shared section once",
  virtualSilicon.includes("<CustomerSavingsSection />")
  && virtualSilicon.includes('href="#customer-savings"')
  && !virtualSilicon.includes("fixtures/")
  && !virtualSilicon.includes('"use client"'));
check("compute proof page mounts the same section",
  computeProof.includes("<CustomerSavingsSection />")
  && computeProof.includes('href="#customer-savings"'));
check("acquisition page links the section and mounts the gate audit",
  acquisition.includes("<CustomerSavingsPointer />")
  && acquisition.includes("<AcquisitionGateAudit />"));
check("opportunity page links the section", opportunity.includes("<CustomerSavingsPointer />"));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package script is wired",
  pkg.scripts?.["check:customer-savings"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-savings.ts");

if (failed) {
  console.log(`FAIL check-customer-savings (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-customer-savings (${n} checks)`);
