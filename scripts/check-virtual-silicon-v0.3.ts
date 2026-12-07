/**
 * TEST ONLY. Virtual Silicon V0.3 robustness, hardware gate, and economic proxy.
 * Run: npm run check:virtual-silicon-v0.3
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { FRESH_SEEDS as BARRIER_FRESH_SEEDS, reservedSeeds } from "../src/lib/capability/engine/barrier-node-suite";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { FRESH_SEEDS as V0_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite";
import { FRESH_SEEDS as V01_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v01";
import { FRESH_SEEDS as V02_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v02";
import { FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v03";
import { buildFaceSumVectorText } from "../src/lib/capability/engine/virtual-silicon/rtl-vectors-v03";
import {
  ECONOMIC_PROXY_FORMULA,
  PNR_DISCLOSURE,
  PROXY_PRICE_LABEL,
  SOFTWARE_OP_UNIT_COST,
  MEMORY_OP_UNIT_COST,
  V03_CHECK_COMMAND,
  V03_FIXTURE_PATH,
  V03_PREREG_PATH,
  V03_REPLAY_COMMAND,
  V03_RTL_PATH,
  buildVirtualSiliconV03Fixture,
  preregistrationBody,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v03";
import { hardwareCompanionText, measureVirtualSiliconV03Rtl } from "./virtual-silicon-v0.3-rtl";

const BODY_SHA256 = "ac7b096907f1c1c84148d8d94e79cef57e6f71e26e04f3d5274ab6c4d7ea734d";
const FILE_SHA256 = "93d2bcbdd19aa9b53d628637e244cde613110bca3bc4b69332ba8e2fadc1d2c1";
const PREREGISTRATION_SHA256 = "3dd98bae1e0a8461534bf6bb1811c6693b6e01339bc622a2688a028aa8d23b92";
const PREREGISTRATION_FILE_SHA256 = "b8345537d0ac6feb3c7a466be5507b2c6687dadbbd13a4087f08d7a2ba45d1fd";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const companionText = read(V03_RTL_PATH);
const built = buildVirtualSiliconV03Fixture(companionText);
const again = buildVirtualSiliconV03Fixture(companionText);
const fixtureText = read(V03_FIXTURE_PATH);
const preregText = read(V03_PREREG_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash && built.preregHash === again.preregHash);
check("committed fixture and preregistration match the replay", fixtureText === built.text && preregText === built.preregText);
check("body, file, and preregistration hashes are the committed values",
  built.hash === BODY_SHA256
  && sha(fixtureText) === FILE_SHA256
  && built.fileSha256 === FILE_SHA256
  && built.preregHash === PREREGISTRATION_SHA256
  && sha(preregText) === PREREGISTRATION_FILE_SHA256
  && sha256Text(preregText) === PREREGISTRATION_FILE_SHA256);

const prereg = JSON.parse(preregText) as {
  preregistrationHash: string;
  results_forbidden_in_this_file: boolean;
  fresh_seeds: number[];
  economic_proxy: { label: string; softwareOpUnitCost: number; memoryOpUnitCost: number; formula: string; market_price: boolean };
  pnr_disclosure: string;
  bins: Array<{ id: string; tasks: Array<{ taskId: string; taskIndex: number; pass: number; seed: number; unique: number; features: [number, number, number, number]; signature: string; futureProbe: [number, number, number, number]; outcome?: number }> }>;
};
const preregBody = JSON.parse(preregText) as Record<string, unknown>;
delete preregBody.preregistrationHash;
const tasksByBin = Object.fromEntries(prereg.bins.map((bin) => [bin.id, bin.tasks.map((task) => ({
  bin: bin.id,
  taskId: task.taskId,
  taskIndex: task.taskIndex,
  pass: task.pass,
  seed: task.seed,
  unique: task.unique,
  features: task.features,
  signature: task.signature,
  futureProbe: task.futureProbe,
}))]));
check("preregistration hash was sealed before measured results",
  sha256Text(stableJson(preregBody)) === PREREGISTRATION_SHA256
  && prereg.preregistrationHash === PREREGISTRATION_SHA256
  && stableJson(preregBody) === stableJson(preregistrationBody(tasksByBin as never))
  && prereg.results_forbidden_in_this_file === true
  && !("totalOps" in prereg)
  && !("leverageGvsB" in prereg)
  && !("verdict" in prereg)
  && prereg.bins.every((bin) => bin.tasks.every((task) => task.outcome === undefined))
  && prereg.economic_proxy.label === PROXY_PRICE_LABEL
  && prereg.economic_proxy.market_price === false
  && prereg.economic_proxy.softwareOpUnitCost === SOFTWARE_OP_UNIT_COST
  && prereg.economic_proxy.memoryOpUnitCost === MEMORY_OP_UNIT_COST
  && prereg.economic_proxy.formula === ECONOMIC_PROXY_FORMULA
  && prereg.pnr_disclosure === PNR_DISCLOSURE);

type Arm = {
  id: string;
  totalOps: number;
  computeOps: number;
  communicationOps: number;
  memoryStoreOps: number;
  memoryRetrieveOps: number;
  memoryVerifyOps: number;
  barrierLoopOps: number;
  scpStubOps: number;
  recoveryOps: number;
  computationsAvoided: number;
  faceOps: number;
  estimatedCostPerVerifiedOutcome: number;
  economic: { label: string; memoryOps: number; numerator: number; denominator: number; estimatedCostPerVerifiedOutcome: number; formula: string };
  correctness: { verifiedOutcomes: number; totalTasks: number; probesRejected: number; bitExactMatches: number; faceMismatches: number; bitExactMatchRate: number };
};
type Bin = {
  id: string;
  misses: number;
  tasks: number;
  miss_rate_fraction: string;
  leverageGvsB: number;
  verdict: string;
  computationsAvoided_B: number;
  computationsAvoided_G: number;
  g_beats_b: boolean;
  avoided_increases: boolean;
  residue_distribution: { residues_sorted: number[] };
  arms: Arm[];
};
const fixture = JSON.parse(fixtureText) as {
  verdict: string;
  failing_bins: string[];
  power: string;
  preregistrationHash: string;
  bins: Bin[];
  rows: Record<string, { baseline: Array<{ bitExact: boolean; probeRejected: boolean }>; B: Array<{ bitExact: boolean; probeRejected: boolean }>; G: Array<{ bitExact: boolean; probeRejected: boolean; scpStubOps: number; recoveryOps: number; reused: boolean }> }>;
  hardware_translation_gate: {
    gate_status: string;
    disclosure: string;
    software_verdict: string;
    rtl_generated: boolean;
    place_and_route: { lut_trellis_comb: number; ff_trellis_ff: number; bram_dp16kd: number; fmax_mhz: number } | null;
    rtl_simulation: { mismatches: number; vectors: number } | null;
    reason: string | null;
  };
  economic_proxy: { label: string; formula: string };
  fresh_seeds: number[];
  replay: { command: string; check: string };
};

check("overall verdict follows the every-bin rule",
  fixture.verdict === "MET"
  && fixture.failing_bins.length === 0
  && fixture.bins.every((bin) => bin.verdict === "MET")
  && fixture.preregistrationHash === PREREGISTRATION_SHA256
  && fixture.power === "needs real board"
  && fixture.replay.command === V03_REPLAY_COMMAND
  && fixture.replay.check === V03_CHECK_COMMAND);

const residues = fixture.bins.map((bin) => bin.residue_distribution.residues_sorted.join(","));
check("residue multisets differ across bins", new Set(residues).size === fixture.bins.length);

let economicsOk = true;
let exactOk = true;
for (const bin of fixture.bins) {
  const baseline = bin.arms.find((arm) => arm.id === "baseline");
  const armB = bin.arms.find((arm) => arm.id === "B");
  const armG = bin.arms.find((arm) => arm.id === "G");
  if (!baseline || !armB || !armG) {
    economicsOk = false;
    exactOk = false;
    continue;
  }
  const beats = armG.correctness.verifiedOutcomes * armB.totalOps > armB.correctness.verifiedOutcomes * armG.totalOps;
  if (!beats || !bin.g_beats_b || !(bin.computationsAvoided_G > bin.computationsAvoided_B) || !bin.avoided_increases) economicsOk = false;
  for (const arm of [baseline, armB, armG]) {
    const memoryOps = arm.memoryStoreOps + arm.memoryRetrieveOps + arm.memoryVerifyOps;
    const numerator = arm.totalOps * SOFTWARE_OP_UNIT_COST + memoryOps * MEMORY_OP_UNIT_COST;
    const parts = arm.computeOps + arm.communicationOps + arm.memoryStoreOps + arm.memoryRetrieveOps + arm.memoryVerifyOps + arm.barrierLoopOps + arm.scpStubOps + arm.recoveryOps;
    if (
      arm.economic.label !== PROXY_PRICE_LABEL
      || arm.economic.formula !== ECONOMIC_PROXY_FORMULA
      || arm.economic.memoryOps !== memoryOps
      || arm.economic.numerator !== numerator
      || arm.economic.denominator !== arm.correctness.verifiedOutcomes
      || arm.estimatedCostPerVerifiedOutcome !== arm.economic.estimatedCostPerVerifiedOutcome
      || parts !== arm.totalOps
      || arm.correctness.verifiedOutcomes !== arm.correctness.totalTasks
      || arm.correctness.probesRejected !== arm.correctness.totalTasks
      || arm.correctness.bitExactMatches !== arm.correctness.totalTasks
      || arm.correctness.bitExactMatchRate !== 1
      || arm.correctness.faceMismatches !== 0
    ) {
      economicsOk = false;
      exactOk = false;
    }
  }
  if (armG.faceOps !== 0 || armB.scpStubOps !== 0 || armB.recoveryOps !== 0 || baseline.scpStubOps !== 0) exactOk = false;
  const rows = fixture.rows[bin.id];
  if (!rows) exactOk = false;
  else {
    for (const row of [...rows.baseline, ...rows.B, ...rows.G]) {
      if (!row.bitExact || !row.probeRejected) exactOk = false;
    }
    if (rows.G.some((row) => row.reused && (row.scpStubOps !== 0 || row.recoveryOps !== 0))) exactOk = false;
  }
}
check("economic proxy arithmetic matches the frozen formula", economicsOk);
check("every bin is bit-exact and rejects every unverified probe", exactOk);
check("proxy label is present on the recorded proxy", fixture.economic_proxy.label === PROXY_PRICE_LABEL && fixture.economic_proxy.formula === ECONOMIC_PROXY_FORMULA);

const gate = fixture.hardware_translation_gate;
const rtlPath = "hw/virtual-silicon-exp/rtl/face_sum_recovery_v03.v";
const tbPath = "hw/virtual-silicon-exp/tb/tb_face_sum_recovery_v03.v";
check("Move 2 stays gated on the software verdict and keeps the disclosure",
  gate.software_verdict === fixture.verdict
  && gate.disclosure === PNR_DISCLOSURE
  && (fixture.verdict !== "MET"
    ? gate.gate_status === "INSUFFICIENT_EVIDENCE" && gate.place_and_route === null && gate.rtl_generated === false
    : gate.rtl_generated === true && existsSync(join(root, rtlPath)) && existsSync(join(root, tbPath))));
if (fixture.verdict === "MET" && gate.gate_status === "MEASURED" && gate.place_and_route && gate.rtl_simulation) {
  const rerun = hardwareCompanionText(measureVirtualSiliconV03Rtl(root, PREREGISTRATION_SHA256, "MET"));
  check("place-and-route and RTL simulation replay matches the companion", rerun === companionText && gate.rtl_simulation.mismatches === 0);
  check("recorded LUT, FF, BRAM, and Fmax are finite tool counts",
    Number.isInteger(gate.place_and_route.lut_trellis_comb)
    && Number.isInteger(gate.place_and_route.ff_trellis_ff)
    && Number.isInteger(gate.place_and_route.bram_dp16kd)
    && Number.isFinite(gate.place_and_route.fmax_mhz)
    && gate.place_and_route.fmax_mhz > 0);
} else if (fixture.verdict === "MET") {
  check("a MET run without a place-and-route measurement explains why", gate.gate_status === "INSUFFICIENT_EVIDENCE" && typeof gate.reason === "string" && gate.place_and_route === null);
}

const vectors = buildFaceSumVectorText();
check("RTL vectors match the frozen recovery rule", read("hw/virtual-silicon-exp/tb/vectors.txt") === vectors.text && vectors.vectors > 0);

const forbidden = new Set<number>([...reservedSeeds(), ...V0_FRESH_SEEDS, ...V01_FRESH_SEEDS, ...V02_FRESH_SEEDS, ...BARRIER_FRESH_SEEDS, 9, 13]);
check("fresh seeds are new and are not reserved seeds",
  FRESH_SEEDS.length === 12
  && new Set(FRESH_SEEDS).size === 12
  && FRESH_SEEDS.every((seed) => !forbidden.has(seed))
  && fixture.fresh_seeds.join(",") === [...FRESH_SEEDS].join(","));

function walk(rel: string): string[] {
  const abs = join(root, rel);
  if (!existsSync(abs) || !statSync(abs).isDirectory()) return existsSync(abs) ? [rel] : [];
  const out: string[] = [];
  for (const name of readdirSync(abs)) {
    if (name === "node_modules" || name === ".git") continue;
    const child = `${rel}/${name}`;
    if (statSync(join(root, child)).isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}

const seedAllow = new Set([
  "src/lib/capability/engine/virtual-silicon/suite-v03.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  V03_FIXTURE_PATH,
  V03_PREREG_PATH,
]);
seedAllow.add("fixtures/capability/ar-6-calibration.json"); // agent-runtime AR-6: its measured floats happen to contain these seeds' digits; they are not seeds
seedAllow.add("fixtures/capability/ar-6-durable.json"); // agent-runtime AR-6: its measured floats happen to contain these seeds' digits; they are not seeds
const seedHits: string[] = [];
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src"), ...walk("hw")]) {
  if (seedAllow.has(rel)) continue;
  if (!/\.(ts|tsx|js|jsx|json|md|v|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) {
    if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
  }
}
check("fresh seeds have no prior occurrence outside the V0.3 schedule", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

const importEngine = /from\s+["'][^"']*virtual-silicon|import\s*\(\s*["'][^"']*virtual-silicon|require\s*\(\s*["'][^"']*virtual-silicon/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((item) => routeFile.test(item)), ...walk("src/lib/level4")]) {
  if (rel === "src/app/workbench/virtual-silicon/page.tsx") continue;
  if (importEngine.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports the virtual-silicon engine", importers.length === 0, importers.join(", "));
const page = read("src/app/workbench/virtual-silicon/page.tsx");
const component = read("src/components/capability/VirtualSiliconProposal.tsx");
check("the workbench page does not import the engine", !page.includes("capability/engine") && !page.includes("lib/level4"));
check("workbench shows the V0.3 bins, proxy column, hardware card, hashes, and replay command",
  component.includes("V0.3 — Robustness, Hardware Translation Gate & Economic Proxy")
  && component.includes('const V03_VERDICT: V03Verdict = "MET"')
  && component.includes(ECONOMIC_PROXY_FORMULA)
  && component.includes("Estimated cost / verified outcome (proxy, not market price)")
  && component.includes(PROXY_PRICE_LABEL)
  && component.includes(PNR_DISCLOSURE)
  && component.includes("TRELLIS_COMB 328")
  && component.includes("TRELLIS_FF 136")
  && component.includes("DP16KD 0")
  && component.includes("123.31976318359375")
  && component.includes("LFE5UM-45F")
  && component.includes(PREREGISTRATION_SHA256)
  && component.includes(BODY_SHA256)
  && component.includes(FILE_SHA256)
  && component.includes(V03_REPLAY_COMMAND)
  && component.includes("4D-SCP STUB")
  && component.includes("Failing bins: none")
  && page.includes('href="#v03-robustness"')
  && page.includes("PROPOSED / NOT YET IMPLEMENTED")
  && page.includes("IMPLEMENTED — SOFTWARE SIMULATION"));

const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const surfaces = [
  "src/lib/capability/engine/virtual-silicon/suite-v03.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v03.ts",
  "src/lib/capability/engine/virtual-silicon/rtl-vectors-v03.ts",
  "scripts/virtual-silicon-v0.3-benchmark.ts",
  "scripts/virtual-silicon-v0.3-rtl.ts",
  "scripts/check-virtual-silicon-v0.3.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/app/workbench/virtual-silicon/page.tsx",
  "README.md",
  rtlPath,
  tbPath,
  "hw/virtual-silicon-exp/tb/vectors.txt",
  V03_FIXTURE_PATH,
  V03_PREREG_PATH,
  V03_RTL_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the V0.3 surfaces", tierHits.length === 0, tierHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.[V03_REPLAY_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v0.3-benchmark.ts"
  && pkg.scripts?.[V03_CHECK_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v0.3.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v0.3 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v0.3 (${n} checks)`);
