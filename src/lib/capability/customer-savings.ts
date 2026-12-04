/**
 * Read-only view of measured Virtual Silicon savings.
 * Numbers come from the frozen fixtures. This module does not write them.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CUSTOMER_SAVINGS_TITLE } from "@/lib/capability/acquisition-gate-audit";

export const PROXY_LABEL = "proxy, not market price";
export const PNR_LABEL = "software simulation + place-and-route estimate only";
export const SECTION_TITLE = CUSTOMER_SAVINGS_TITLE;

const V01_PATH = "fixtures/capability/virtual-silicon-v0.1.json";
const V02_PATH = "fixtures/capability/virtual-silicon-v0.2.json";
const V03_PATH = "fixtures/capability/virtual-silicon-v0.3.json";
const V03_RTL_PATH = "fixtures/capability/virtual-silicon-v0.3-rtl.json";
const V04_PATH = "fixtures/capability/virtual-silicon-v0.4.json";
const V05_PATH = "fixtures/capability/virtual-silicon-v0.5.json";

export type OperationsSavedSource = "fixture" | "derived from fixture data";

export type ProxyArm = {
  id: string;
  label: string;
  estimatedCostPerVerifiedOutcome: number;
};

export type SavingsRow = {
  milestone: string;
  scope: string;
  fixturePath: string;
  verdict: "MET";
  operationsSaved: number;
  operationsSavedSource: OperationsSavedSource;
  computationsAvoidedB: number;
  computationsAvoidedG: number;
  opsPerVerifiedOutcomeB: number;
  opsPerVerifiedOutcomeG: number;
  verifiedOutcomes: number;
  leverageGvsB: number;
  proxy: ProxyArm[] | null;
  stubLabel: string;
  edgeNodeNote: string | null;
};

export type NotSavingsNote = {
  milestone: string;
  verdict: string;
  leverageName: string;
  leverage: number;
  fixturePath: string;
};

export type OmittedMilestone = {
  milestone: string;
  reason: string;
};

export type UnmappedMilestone = {
  milestone: string;
  verdict: "INSUFFICIENT_EVIDENCE";
  reason: string;
  fixturePath: string;
};

/** V0.9 measured comparison. Every number is a recorded fixture field read through the frozen V0.9 field map. */
export type MeasuredComparison = {
  milestone: "V0.9";
  verdict: string;
  fixturePath: string;
  label: typeof PROXY_LABEL;
  opsPerVerifiedOutcome: { flat: number; v08: number; v09: number };
  proxyCostPerVerifiedOutcome: { flat: number; v08: number; v09: number };
  opsReductionVsFlat: number;
  proxyReductionVsFlat: number;
  proxyLowerThanFlat: boolean;
  statement: string;
};

/** V1.0 measured comparison. Every number is a recorded fixture field read through the frozen V1.0 field map. */
export type MeasuredComparisonV10 = {
  milestone: "V1.0";
  verdict: string;
  fixturePath: string;
  label: typeof PROXY_LABEL;
  opsPerVerifiedOutcome: { flat: number; flatClosedForm: number; v09: number; v10: number };
  proxyCostPerVerifiedOutcome: { flat: number; flatClosedForm: number; v09: number; v10: number };
  opsReductionVsV09: number;
  proxyReductionVsV09: number;
  opsReductionVsFlat: number;
  proxyReductionVsFlat: number;
  savingBaselines: string[];
  noSavingBaselines: string[];
  statement: string;
};

export type HardwarePerformance = {
  label: typeof PNR_LABEL;
  disclosure: string;
  lutTrellisComb: number;
  ffTrellisFf: number;
  bramDp16kd: number;
  fmaxMhz: number;
  chosenSeed: number;
  device: string;
  fixturePath: string;
};

export type CustomerSavingsReport = {
  title: typeof SECTION_TITLE;
  rows: SavingsRow[];
  notSavings: NotSavingsNote[];
  omitted: OmittedMilestone[];
  unmapped: UnmappedMilestone[];
  measured: MeasuredComparison[];
  measuredV10: MeasuredComparisonV10[];
  hardware: HardwarePerformance;
  power: "needs real board";
  proxyLabel: typeof PROXY_LABEL;
  proxyUnits: {
    softwareOpUnitCost: number;
    memoryOpUnitCost: number;
  };
  stubLabel: string;
  statements: {
    power: "Power needs real board.";
    billing: "No live customer billing is claimed.";
    chip: "Not a physical chip claim.";
    phi: "No PHI. No clinical claims.";
    countedOps: "These ratios are counted software operations. They are not a device speedup.";
    noByteEnergy: "No byte, energy, or bandwidth saving is claimed.";
    unwired: "4D-SCP stays unwired.";
    proposed: "Milestones V1, V2, V3, and V4 stay PROPOSED and NOT YET IMPLEMENTED.";
  };
};

function repoRoot(): string {
  const starts = [process.cwd()];
  try {
    starts.push(dirname(fileURLToPath(import.meta.url)));
  } catch {
    // The process working directory is the other candidate.
  }
  for (const start of starts) {
    let dir = start;
    for (let hop = 0; hop < 8; hop += 1) {
      if (existsSync(join(dir, "package.json")) && existsSync(join(dir, V02_PATH))) return dir;
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  throw new Error("customer savings fixture root was not found");
}

function readJson(rel: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(readFileSync(join(repoRoot(), rel), "utf8"));
  if (!isRecord(parsed)) throw new Error(`${rel} is not an object`);
  return parsed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function num(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`fixture field ${key} is not a finite number`);
  }
  return value;
}

function str(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`fixture field ${key} is not text`);
  }
  return value;
}

function findArm(arms: unknown, id: string): Record<string, unknown> {
  if (!Array.isArray(arms)) throw new Error("arms are missing");
  for (const arm of arms) {
    if (!isRecord(arm)) continue;
    if (arm.id === id || arm.arm === id) return arm;
  }
  throw new Error(`arm ${id} is missing`);
}

function aggregateOf(arm: Record<string, unknown>): Record<string, unknown> {
  return isRecord(arm.aggregate) ? arm.aggregate : arm;
}

function verifiedOf(arm: Record<string, unknown>, aggregate: Record<string, unknown>): number {
  if (isRecord(arm.correctness) && typeof arm.correctness.verifiedOutcomes === "number") {
    return arm.correctness.verifiedOutcomes;
  }
  return num(aggregate, "verifiedOutcomes");
}

function proxyOf(arm: Record<string, unknown>): ProxyArm | null {
  if (!isRecord(arm.economic)) return null;
  const label = str(arm.economic, "label");
  if (label !== PROXY_LABEL) throw new Error(`economic proxy label is ${label}`);
  return {
    id: str(arm, "id"),
    label: str(arm, "label"),
    estimatedCostPerVerifiedOutcome: num(arm.economic, "estimatedCostPerVerifiedOutcome"),
  };
}

function readSavingsGroup(
  group: Record<string, unknown>,
  milestone: string,
  scope: string,
  fixturePath: string,
): SavingsRow {
  const verdict = str(group, "verdict");
  if (verdict !== "MET") throw new Error(`${milestone} ${scope} verdict is ${verdict}`);
  const armB = findArm(group.arms, "B");
  const armG = findArm(group.arms, "G");
  const armBase = findArm(group.arms, "baseline");
  const aggB = aggregateOf(armB);
  const aggG = aggregateOf(armG);
  const computationsAvoidedB = num(aggB, "computationsAvoided");
  const computationsAvoidedG = num(aggG, "computationsAvoided");
  if (typeof group.computationsAvoided_B === "number" && group.computationsAvoided_B !== computationsAvoidedB) {
    throw new Error(`${milestone} ${scope} computationsAvoided_B disagrees with Arm B`);
  }
  if (typeof group.computationsAvoided_G === "number" && group.computationsAvoided_G !== computationsAvoidedG) {
    throw new Error(`${milestone} ${scope} computationsAvoided_G disagrees with Arm G`);
  }
  const difference = computationsAvoidedG - computationsAvoidedB;
  if (!Number.isInteger(difference)) throw new Error(`${milestone} ${scope} avoided-count difference is not an integer`);
  let operationsSaved = difference;
  let operationsSavedSource: OperationsSavedSource = "derived from fixture data";
  if (typeof group.computationsAvoided_delta_G_minus_B === "number") {
    if (group.computationsAvoided_delta_G_minus_B !== difference) {
      throw new Error(`${milestone} ${scope} delta disagrees with the avoided counts`);
    }
    operationsSaved = group.computationsAvoided_delta_G_minus_B;
    operationsSavedSource = "fixture";
  }
  const verifiedB = verifiedOf(armB, aggB);
  const verifiedG = verifiedOf(armG, aggG);
  if (verifiedB !== verifiedG || verifiedB <= 0) throw new Error(`${milestone} ${scope} verified outcomes disagree`);
  const proxies = [proxyOf(armBase), proxyOf(armB), proxyOf(armG)];
  const proxy = proxies.every((item) => item !== null) ? proxies.filter((item): item is ProxyArm => item !== null) : null;
  if (proxies.some((item) => item !== null) && proxy === null) {
    throw new Error(`${milestone} ${scope} economic proxy is only on some arms`);
  }
  const stubLabel = str(armG, "scpStubLabel");
  if (!stubLabel.includes("4D-SCP STUB") || !stubLabel.includes("not the RTL 4D-SCP hardware")) {
    throw new Error(`${milestone} ${scope} stub label changed`);
  }
  return {
    milestone,
    scope,
    fixturePath,
    verdict: "MET",
    operationsSaved,
    operationsSavedSource,
    computationsAvoidedB,
    computationsAvoidedG,
    opsPerVerifiedOutcomeB: num(aggB, "opsPerVerifiedOutcome"),
    opsPerVerifiedOutcomeG: num(aggG, "opsPerVerifiedOutcome"),
    verifiedOutcomes: verifiedG,
    leverageGvsB: num(group, "leverageGvsB"),
    proxy,
    stubLabel,
    edgeNodeNote: null,
  };
}

function readHardware(fixture: Record<string, unknown>, companion: Record<string, unknown>): HardwarePerformance {
  const gate = fixture.hardware_translation_gate;
  if (!isRecord(gate)) throw new Error("V0.3 hardware translation gate is missing");
  const place = gate.place_and_route;
  const companionPlace = companion.place_and_route;
  if (!isRecord(place) || !isRecord(companionPlace)) throw new Error("V0.3 place-and-route block is missing");
  const lut = num(place, "lut_trellis_comb");
  const ff = num(place, "ff_trellis_ff");
  const bram = num(place, "bram_dp16kd");
  const fmax = num(place, "fmax_mhz");
  const chosen = num(place, "chosen_seed");
  if (
    num(companionPlace, "lut_trellis_comb") !== lut
    || num(companionPlace, "ff_trellis_ff") !== ff
    || num(companionPlace, "bram_dp16kd") !== bram
    || num(companionPlace, "fmax_mhz") !== fmax
    || num(companionPlace, "chosen_seed") !== chosen
  ) {
    throw new Error("V0.3 place-and-route numbers disagree with the RTL companion fixture");
  }
  const disclosure = str(gate, "disclosure");
  if (!disclosure.startsWith(PNR_LABEL)) throw new Error("V0.3 place-and-route disclosure changed");
  if (str(fixture, "power") !== "needs real board" || str(gate, "power") !== "needs real board") {
    throw new Error("V0.3 power label is not needs real board");
  }
  if (gate.physical_chip_claim !== false) throw new Error("V0.3 physical chip flag is not false");
  const target = gate.target;
  if (!isRecord(target)) throw new Error("V0.3 place-and-route target is missing");
  return {
    label: PNR_LABEL,
    disclosure,
    lutTrellisComb: lut,
    ffTrellisFf: ff,
    bramDp16kd: bram,
    fmaxMhz: fmax,
    chosenSeed: chosen,
    device: str(target, "device"),
    fixturePath: V03_PATH,
  };
}

function readNotMet(rel: string, milestone: string, leverageName: string): NotSavingsNote {
  const fixture = readJson(rel);
  const verdict = str(fixture, "verdict");
  if (verdict === "MET") throw new Error(`${milestone} is MET and belongs in the savings table`);
  return {
    milestone,
    verdict,
    leverageName,
    leverage: num(fixture, leverageName),
    fixturePath: rel,
  };
}

function insufficient(milestone: string, fixturePath: string): UnmappedMilestone {
  return {
    milestone,
    verdict: "INSUFFICIENT_EVIDENCE",
    reason: `${milestone} has no frozen field map. No savings numbers are shown.`,
    fixturePath,
  };
}

/** V0.5 field map. Reads only recorded comparison fields. Returns null when the shape is incomplete. */
function mapV05(fixture: Record<string, unknown>, fixturePath: string): SavingsRow | null {
  if (str(fixture, "milestone") !== "V0.5" || str(fixture, "verdict") !== "MET") return null;
  const row = readSavingsGroup(fixture, "V0.5", str(fixture, "topology_id"), fixturePath);
  if (row.proxy !== null) return null;
  const armB = aggregateOf(findArm(fixture.arms, "B"));
  const armG = aggregateOf(findArm(fixture.arms, "G"));
  if (typeof armB.edgeNodeOps === "number" || typeof armG.edgeNodeOps === "number") {
    const edgeB = num(armB, "edgeNodeOps");
    const edgeG = num(armG, "edgeNodeOps");
    const count = Array.isArray(fixture.edge_nodes) ? fixture.edge_nodes.length : 0;
    if (count === 0 || edgeB !== edgeG) return null;
    row.edgeNodeNote = `The ${count} edge nodes add the same fixed cost to both arms: edgeNodeOps ${formatFixtureNumber(edgeB)} on Arm B and edgeNodeOps ${formatFixtureNumber(edgeG)} on Arm G.`;
  }
  return row;
}

/**
 * Known milestones use a frozen field map. Any other milestone, including a later one
 * with no map, is INSUFFICIENT_EVIDENCE. This function does not throw.
 */
export function readVirtualSiliconMilestone(
  milestone: string,
  fixture: Record<string, unknown>,
  fixturePath: string,
): { kind: "savings"; row: SavingsRow } | { kind: "insufficient"; item: UnmappedMilestone } {
  if (milestone !== "V0.5") return { kind: "insufficient", item: insufficient(milestone, fixturePath) };
  try {
    const row = mapV05(fixture, fixturePath);
    if (!row) return { kind: "insufficient", item: insufficient(milestone, fixturePath) };
    return { kind: "savings", row };
  } catch {
    return { kind: "insufficient", item: insufficient(milestone, fixturePath) };
  }
}

function readV05(): { rows: SavingsRow[]; notSavings: NotSavingsNote[]; omitted: OmittedMilestone[]; unmapped: UnmappedMilestone[] } {
  if (!existsSync(join(repoRoot(), V05_PATH))) {
    return {
      rows: [],
      notSavings: [],
      omitted: [{ milestone: "V0.5", reason: "No V0.5 fixture is on this tree, so V0.5 is not shown." }],
      unmapped: [],
    };
  }
  try {
    const fixture = readJson(V05_PATH);
    const verdict = typeof fixture.verdict === "string" ? fixture.verdict : "";
    if (verdict !== "MET") {
      if (typeof fixture.leverageGvsB !== "number") {
        return {
          rows: [],
          notSavings: [],
          omitted: [{ milestone: "V0.5", reason: `V0.5 verdict is ${verdict}, so it is not shown as savings.` }],
          unmapped: [],
        };
      }
      return {
        rows: [],
        notSavings: [{
          milestone: "V0.5",
          verdict,
          leverageName: "leverageGvsB",
          leverage: fixture.leverageGvsB,
          fixturePath: V05_PATH,
        }],
        omitted: [],
        unmapped: [],
      };
    }
    const mapped = readVirtualSiliconMilestone("V0.5", fixture, V05_PATH);
    if (mapped.kind === "savings") return { rows: [mapped.row], notSavings: [], omitted: [], unmapped: [] };
    return { rows: [], notSavings: [], omitted: [], unmapped: [mapped.item] };
  } catch {
    return { rows: [], notSavings: [], omitted: [], unmapped: [insufficient("V0.5", V05_PATH)] };
  }
}

const V09_PATH = "fixtures/capability/virtual-silicon-v0.9.json";

/**
 * Frozen V0.9 field map. Reads only recorded commercialization fields of the V0.9 fixture.
 * Returns null when any field is missing or the proxy label differs. It does not throw.
 */
export function mapV09(fixture: Record<string, unknown>, fixturePath: string): MeasuredComparison | null {
  try {
    if (fixture.milestone !== "V0.9") return null;
    const verdict = str(fixture, "verdict");
    const money = fixture.commercialization;
    if (!isRecord(money) || money.label !== PROXY_LABEL) return null;
    const ops = money.ops_per_verified_outcome;
    if (!isRecord(ops)) return null;
    if (typeof money.proxy_lower_than_flat !== "boolean") return null;
    return {
      milestone: "V0.9",
      verdict,
      fixturePath,
      label: PROXY_LABEL,
      opsPerVerifiedOutcome: { flat: num(ops, "flat"), v08: num(ops, "v08"), v09: num(ops, "v09") },
      proxyCostPerVerifiedOutcome: {
        flat: num(money, "flat_cost_per_verified_outcome"),
        v08: num(money, "v08_cost_per_verified_outcome"),
        v09: num(money, "v09_cost_per_verified_outcome"),
      },
      opsReductionVsFlat: num(money, "ops_v09_vs_flat_reduction_fraction"),
      proxyReductionVsFlat: num(money, "v09_vs_flat_reduction_fraction"),
      proxyLowerThanFlat: money.proxy_lower_than_flat,
      statement: str(money, "customer_benefit"),
    };
  } catch {
    return null;
  }
}

function readMeasured(): MeasuredComparison[] {
  try {
    if (!existsSync(join(repoRoot(), V09_PATH))) return [];
    const row = mapV09(readJson(V09_PATH), V09_PATH);
    return row ? [row] : [];
  } catch {
    return [];
  }
}

const V10_PATH = "fixtures/capability/virtual-silicon-v1.0.json";
const V10_BASELINES = new Set(["flat", "flat-closed-form", "hierarchical-v0.9"]);

function baselineList(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string" && V10_BASELINES.has(item))) return null;
  return [...value] as string[];
}

/**
 * Frozen V1.0 field map. Reads only recorded commercialization fields of the V1.0 fixture.
 * Returns null when any field is missing or the proxy label differs. It does not throw.
 * A baseline is listed as a saving only when the fixture records a strictly lower proxy cost against it.
 */
export function mapV10(fixture: Record<string, unknown>, fixturePath: string): MeasuredComparisonV10 | null {
  try {
    if (!isRecord(fixture) || fixture.milestone !== "V1.0") return null;
    const verdict = str(fixture, "verdict");
    const money = fixture.commercialization;
    if (!isRecord(money) || money.label !== PROXY_LABEL) return null;
    const ops = money.ops_per_verified_outcome;
    if (!isRecord(ops)) return null;
    const savingBaselines = baselineList(money.saving_baselines);
    const noSavingBaselines = baselineList(money.no_saving_baselines);
    if (!savingBaselines || !noSavingBaselines) return null;
    const proxy = {
      flat: num(money, "flat_cost_per_verified_outcome"),
      flatClosedForm: num(money, "flat_closed_form_cost_per_verified_outcome"),
      v09: num(money, "v09_cost_per_verified_outcome"),
      v10: num(money, "v10_cost_per_verified_outcome"),
    };
    const baselineProxy: Record<string, number> = { flat: proxy.flat, "flat-closed-form": proxy.flatClosedForm, "hierarchical-v0.9": proxy.v09 };
    // No saving is shown unless the recorded proxy is strictly lower than that baseline's.
    if (savingBaselines.some((id) => !(proxy.v10 < baselineProxy[id]!))) return null;
    if (noSavingBaselines.some((id) => proxy.v10 < baselineProxy[id]!)) return null;
    if (savingBaselines.length + noSavingBaselines.length !== V10_BASELINES.size) return null;
    return {
      milestone: "V1.0",
      verdict,
      fixturePath,
      label: PROXY_LABEL,
      opsPerVerifiedOutcome: { flat: num(ops, "flat"), flatClosedForm: num(ops, "flat_closed_form"), v09: num(ops, "v09"), v10: num(ops, "v10") },
      proxyCostPerVerifiedOutcome: proxy,
      opsReductionVsV09: num(money, "ops_v10_vs_v09_reduction_fraction"),
      proxyReductionVsV09: num(money, "v10_vs_v09_reduction_fraction"),
      opsReductionVsFlat: num(money, "ops_v10_vs_flat_reduction_fraction"),
      proxyReductionVsFlat: num(money, "v10_vs_flat_reduction_fraction"),
      savingBaselines,
      noSavingBaselines,
      statement: str(money, "customer_benefit"),
    };
  } catch {
    return null;
  }
}

function readMeasuredV10(): MeasuredComparisonV10[] {
  try {
    if (!existsSync(join(repoRoot(), V10_PATH))) return [];
    const row = mapV10(readJson(V10_PATH), V10_PATH);
    return row ? [row] : [];
  } catch {
    return [];
  }
}

const MAPPED_FIXTURES = new Set([
  "virtual-silicon-v0.2.json",
  "virtual-silicon-v0.3.json",
  "virtual-silicon-v0.4.json",
  "virtual-silicon-v0.5.json",
]);

function readUnmappedFixtures(): UnmappedMilestone[] {
  let names: string[] = [];
  try {
    names = readdirSync(join(repoRoot(), "fixtures/capability"));
  } catch {
    return [];
  }
  const out: UnmappedMilestone[] = [];
  for (const name of names) {
    if (!/^virtual-silicon-v0\.\d+\.json$/.test(name) || MAPPED_FIXTURES.has(name)) continue;
    const fixturePath = `fixtures/capability/${name}`;
    if (fixturePath === V09_PATH && readMeasured().length > 0) continue;
    try {
      const parsed: unknown = JSON.parse(readFileSync(join(repoRoot(), fixturePath), "utf8"));
      const fixture = isRecord(parsed) ? parsed : {};
      const milestone = typeof fixture.milestone === "string" && fixture.milestone.length > 0 ? fixture.milestone : name;
      const mapped = readVirtualSiliconMilestone(milestone, fixture, fixturePath);
      out.push(mapped.kind === "insufficient" ? mapped.item : insufficient(milestone, fixturePath));
    } catch {
      out.push(insufficient(name, fixturePath));
    }
  }
  return out;
}

export function formatFixtureNumber(value: number): string {
  if (!Number.isFinite(value)) throw new Error("cannot format a non-finite fixture number");
  return String(value);
}

export function buildCustomerSavings(): CustomerSavingsReport {
  const v02 = readJson(V02_PATH);
  const v03 = readJson(V03_PATH);
  const v03rtl = readJson(V03_RTL_PATH);
  const v04 = readJson(V04_PATH);
  if (str(v02, "verdict") !== "MET" || str(v02, "milestone") !== "V0.2") throw new Error("V0.2 fixture is not a MET savings record");
  if (str(v03, "verdict") !== "MET" || str(v03, "milestone") !== "V0.3") throw new Error("V0.3 fixture is not a MET savings record");
  if (str(v04, "verdict") !== "MET" || str(v04, "milestone") !== "V0.4") throw new Error("V0.4 fixture is not a MET savings record");

  const economic = v03.economic_proxy;
  if (!isRecord(economic)) throw new Error("V0.3 economic proxy is missing");
  if (str(economic, "label") !== PROXY_LABEL) throw new Error("V0.3 economic proxy label changed");
  const softwareOpUnitCost = num(economic, "softwareOpUnitCost");
  const memoryOpUnitCost = num(economic, "memoryOpUnitCost");

  const v02Tasks = findArm(v02.arms, "baseline");
  const v02Correctness = v02Tasks.correctness;
  if (!isRecord(v02Correctness)) throw new Error("V0.2 baseline correctness is missing");
  const rows: SavingsRow[] = [
    readSavingsGroup(v02, "V0.2", `${num(v02Correctness, "totalTasks")} tasks`, V02_PATH),
  ];

  if (!Array.isArray(v03.bins)) throw new Error("V0.3 bins are missing");
  for (const bin of v03.bins) {
    if (!isRecord(bin)) throw new Error("V0.3 bin is not an object");
    const row = readSavingsGroup(bin, "V0.3", `${str(bin, "label")} ${str(bin, "miss_rate_fraction")}`, V03_PATH);
    if (row.proxy === null) throw new Error(`V0.3 ${row.scope} is missing the economic proxy`);
    for (const arm of row.proxy) {
      const source = findArm(bin.arms, arm.id);
      if (!isRecord(source.economic)) throw new Error("V0.3 proxy arm drifted");
      if (num(source.economic, "softwareOpUnitCost") !== softwareOpUnitCost) throw new Error("V0.3 software-op cost drifted");
      if (num(source.economic, "memoryOpUnitCost") !== memoryOpUnitCost) throw new Error("V0.3 memory-op cost drifted");
    }
    rows.push(row);
  }

  if (!Array.isArray(v04.clusters)) throw new Error("V0.4 clusters are missing");
  for (const cluster of v04.clusters) {
    if (!isRecord(cluster)) throw new Error("V0.4 cluster is not an object");
    const row = readSavingsGroup(cluster, "V0.4", str(cluster, "id"), V04_PATH);
    if (row.proxy !== null) throw new Error("V0.4 fixture gained an economic proxy this reader does not know");
    rows.push(row);
  }

  const v05 = readV05();
  if (v05.rows.length > 0) rows.push(...v05.rows);
  const unmapped = [...v05.unmapped, ...readUnmappedFixtures()];
  const measured = readMeasured();
  const measuredV10 = readMeasuredV10();
  const stubLabel = rows[0]?.stubLabel;
  if (!stubLabel || rows.some((row) => row.stubLabel !== stubLabel)) {
    throw new Error("4D-SCP STUB label is not the same on every MET row");
  }

  return {
    title: SECTION_TITLE,
    rows,
    notSavings: [readNotMet(V01_PATH, "V0.1", "leverageFvsB"), ...v05.notSavings],
    omitted: v05.omitted,
    unmapped,
    measured,
    measuredV10,
    hardware: readHardware(v03, v03rtl),
    power: "needs real board",
    proxyLabel: PROXY_LABEL,
    proxyUnits: { softwareOpUnitCost, memoryOpUnitCost },
    stubLabel,
    statements: {
      power: "Power needs real board.",
      billing: "No live customer billing is claimed.",
      chip: "Not a physical chip claim.",
      phi: "No PHI. No clinical claims.",
      countedOps: "These ratios are counted software operations. They are not a device speedup.",
      noByteEnergy: "No byte, energy, or bandwidth saving is claimed.",
      unwired: "4D-SCP stays unwired.",
      proposed: "Milestones V1, V2, V3, and V4 stay PROPOSED and NOT YET IMPLEMENTED.",
    },
  };
}
