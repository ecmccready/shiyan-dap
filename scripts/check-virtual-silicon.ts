/** TEST ONLY. Aethel Virtual Silicon stays a proposed, unwired architecture.
 * No network, no writes, no benchmark runs.
 * Run: npm run check:virtual-silicon
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const page = "src/app/workbench/virtual-silicon/page.tsx";
const component = "src/components/capability/VirtualSiliconProposal.tsx";
const typesFile = "src/lib/capability/virtual-silicon-types.ts";
const home = "src/app/page.tsx";
const proof = "src/app/workbench/compute-proof/page.tsx";
const readmePath = "README.md";

const pageText = read(page);
const componentText = read(component);
const typesText = read(typesFile);
const homeText = read(home);
const proofText = read(proof);
const readme = read(readmePath);
const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };

const FRAMING = "This is a proposed architecture, not an established performance theorem.";
const BLACKWELL =
  "NVIDIA Blackwell is an architectural reference for organizational principles only: dual-die coordination, specialized engines, high-speed interconnect, and reliability. This proposal is not a copy of the physical layout. It is not a physical chip. It does not compete with or replace NVIDIA Blackwell or Google's TPU.";
const EQUATION = "Z_{t+1} = A( ∪_i T_i [ B_i ( C_i(X_t), M_t ) ] )";
const CELL = "T_i = (V_i, E_i, F_i, S_i)";
const STACK = "A(∪_i T_i[B_i(C_i(X_t), M_t)])";

check("page exists", existsSync(join(root, page)));
check("component exists", existsSync(join(root, component)));
check("types file exists", existsSync(join(root, typesFile)));
check("page is a server component", !pageText.includes('"use client"') && !pageText.includes("'use client'"));
check("component is a server component", !componentText.includes('"use client"') && !componentText.includes("'use client'"));
check("page uses the shared header, licensing notice, and wiring status",
  pageText.includes("<SiteHeader") && pageText.includes("<LicensingNotice") && pageText.includes("<WiringStatus"));
check("page renders the proposal component", pageText.includes("<VirtualSiliconProposal"));

check("page carries the prominent status badge", pageText.includes("PROPOSED / NOT YET IMPLEMENTED"));
check("component carries PROPOSED and NOT YET IMPLEMENTED",
  componentText.includes("PROPOSED") && componentText.includes("NOT YET IMPLEMENTED"));
check("page states the framing sentence", pageText.includes(FRAMING));
check("component states the framing sentence", componentText.includes(FRAMING));
check("README states the framing sentence", readme.includes(FRAMING));

for (const [rel, text] of [["page", pageText], ["README", readme]] as const) {
  check(`${rel} carries the Blackwell principles-only disclaimer`, text.includes(BLACKWELL));
}
check("component repeats the Blackwell limits",
  componentText.includes("organizational principles only")
  && componentText.includes("not a copy of the physical layout")
  && componentText.includes("not a physical chip")
  && componentText.includes("does not compete with or replace NVIDIA Blackwell"));

const tiers = ["AETHEL NODE", "Execution and optimization", "TETRAHEDRAL MULTISCALE FABRIC", "VIRTUAL SILICON ENGINEERING"];
for (let i = 0; i < tiers.length; i += 1) {
  const name = tiers[i]!;
  const start = componentText.indexOf(name);
  const next = i + 1 < tiers.length ? componentText.indexOf(tiers[i + 1]!, start + name.length) : componentText.indexOf("Organizational principles reference", start);
  const block = start >= 0 && next > start ? componentText.slice(start, next) : "";
  const labeled = block.includes("NOT YET IMPLEMENTED") || block.includes("PROPOSED INTEGRATION");
  check(`tier ${name} is labeled proposed or not yet implemented`, start >= 0 && labeled, block.slice(0, 180));
}
check("tier 2 keeps the simulation and integration labels",
  componentText.includes("SIMULATION ONLY — UNWIRED") && componentText.includes("PROPOSED INTEGRATION"));

const levels = [
  "Tetrahedral processing cell",
  "Tetrahedral cluster",
  "Multiscale virtual chip",
  "Autonomous chip orchestration",
];
check("four proposed levels are named", levels.every((name) => componentText.includes(name)));
check("level cards use the proposed and not-yet-implemented marks",
  /LEVELS\.map[\s\S]*?<ProposedMarks/.test(componentText)
  && componentText.includes('function ProposedMarks()')
  && componentText.includes('label="PROPOSED"')
  && componentText.includes('label="NOT YET IMPLEMENTED"'));
check("proposed Level 4 is not the Level 4 plant",
  componentText.includes("It does not replace the Level 4 plant")
  && pageText.includes("It does not replace the Level 4 plant")
  && pageText.includes("does not write into Level 4"));

check("cell formula is present", componentText.includes(CELL) && typesText.includes(CELL));
check("system equation is present", componentText.includes(EQUATION) && typesText.includes(EQUATION));
const symbols = [
  ["C_i", "4D-SCP processing"],
  ["B_i", "BarrierNode execution and reuse control"],
  ["M_t", "verified experience"],
  ["T_i", "tetrahedral coordination"],
  ["A", "Aethel orchestration"],
  ["Z_{t+1}", "verified system outcome"],
];
for (const [symbol, meaning] of symbols) {
  check(`symbol ${symbol} is defined`, componentText.toLowerCase().includes(meaning.toLowerCase()));
}

check("milestones table has an Evidence required column", componentText.includes("Evidence required"));
for (const id of ["V0", "V1", "V2", "V3", "V4"]) {
  check(`milestone ${id} is present`, componentText.includes(`"${id}"`) && typesText.includes(`"${id}"`));
}
check("milestone rows carry the proposed marks", /MILESTONES\.map[\s\S]*?<ProposedMarks/.test(componentText));
check("milestone intents are named",
  componentText.includes("Specification and types")
  && componentText.includes("Cell and cluster software simulation")
  && componentText.includes("RTL generation and cycle-accurate verification")
  && componentText.includes("FPGA hardware bring-up and real-board power and timing measurement")
  && componentText.includes("ASIC design handoff and independent signoff"));

const configurations = [
  "Baseline flat/fixed",
  "4D-SCP processing alone",
  "BarrierNode + tetrahedral coordination",
  "Full proposed integrated stack",
];
check("four benchmark configurations are listed", configurations.every((name) => componentText.includes(name)));
check("full stack formula is the proposed configuration", componentText.includes(STACK));
check("benchmark is labeled proposed and not yet run", componentText.includes("PROPOSED — NOT YET RUN"));
check("full-stack benchmark plan states that zero runs of that plan have been executed",
  componentText.includes("Zero runs of this full-stack plan have been executed yet."));
check("V0 software simulation is marked implemented",
  componentText.includes("IMPLEMENTED — SOFTWARE SIMULATION")
  && componentText.includes('id: "V0"')
  && componentText.includes('status: "IMPLEMENTED"')
  && componentText.includes("4D-SCP STUB")
  && componentText.includes("not the RTL 4D-SCP hardware")
  && componentText.includes("V - E + F = 2"));
for (const id of ["V1", "V2", "V3", "V4"]) {
  const start = componentText.indexOf(`id: "${id}"`);
  const next = id === "V4"
    ? componentText.indexOf("const CONFIGURATIONS", start)
    : componentText.indexOf(`id: "V${Number(id.slice(1)) + 1}"`, start + 4);
  const block = start >= 0 && next > start ? componentText.slice(start, next) : "";
  check(`milestone ${id} stays proposed and not yet implemented`,
    block.includes('status: "PROPOSED"') && !block.includes("IMPLEMENTED"));
}
check("benchmark requires pre-registration, fresh seeds, full cost, and probe rejection",
  componentText.includes("Pre-registration, fresh untouched seeds, full cost accounting, and 100% probe rejection are required before any run."));

check("power stays needs real board", pageText.includes("needs real board") && componentText.includes("needs real board"));
check("acquisition gate stays locked at 0 of 5", pageText.includes("LOCKED, 0 of 5"));
check("4D-SCP stays unwired", pageText.includes("4D-SCP stays unwired") && componentText.includes("4D-SCP stays unwired"));
check("no PHI and no clinical claims", pageText.includes("No PHI") && pageText.includes("No clinical claims"));
check("proposal is experimental software only", pageText.includes("Experimental software architecture proposal only"));
check("page links the existing evidence pages",
  pageText.includes('href="/workbench/compute-proof"') && pageText.includes('href="/workbench/universal-improvement"'));
check("component links the existing evidence pages",
  componentText.includes('href="/workbench/compute-proof"') && componentText.includes('href="/workbench/universal-improvement"'));
check("existing simulation is kept separate",
  componentText.includes("not measurements of Aethel Virtual Silicon")
  && componentText.includes("Adaptive v4")
  && componentText.includes("BarrierNode v1")
  && componentText.includes("4D-SCP RTL simulation"));

check("title, subtitle, and description are present",
  pageText.includes("AETHEL VIRTUAL SILICON")
  && pageText.includes("Tetrahedral Multiscale Computational Architecture")
  && pageText.includes("An evolutionary Shiyan DAP development combining autonomous orchestration, bounded computation, specialized state processing and a four-vertex/six-edge computational topology."));

check("types header says proposed and unimplemented", /proposed and unimplemented/i.test(typesText));
check("types header says zero imports", /zero imports/i.test(typesText));
check("types file has no import and no runtime export",
  !/^\s*import\s/m.test(typesText)
  && !/\brequire\s*\(/.test(typesText)
  && !/\bexport const\b|\bexport function\b|\bexport class\b|\bexport default\b/.test(typesText));
const typesCode = typesText.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
check("types file has no function or class", !/\bfunction\b|\bclass\b/.test(typesCode));
for (const name of [
  "TetrahedralCellSpec",
  "VirtualSiliconSystemEquation",
  "VirtualSiliconLevel",
  "VirtualSiliconLevels",
  "VirtualSiliconMilestone",
  "VirtualSiliconMilestones",
  "VirtualSiliconBenchmarkPlan",
  "VirtualSiliconBenchmarkConfiguration",
]) {
  check(`types file exports ${name}`, new RegExp(`export (interface|type) ${name}\\b`).test(typesText));
}

function walk(rel: string): string[] {
  const abs = join(root, rel);
  if (!existsSync(abs)) return [];
  if (!statSync(abs).isDirectory()) return [rel];
  const out: string[] = [];
  for (const name of readdirSync(abs)) {
    const child = `${rel}/${name}`;
    if (statSync(join(root, child)).isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}

const importTypes = /from\s+["'][^"']*virtual-silicon-types["']|import\s*\(\s*["'][^"']*virtual-silicon-types["']|require\s*\(\s*["'][^"']*virtual-silicon-types["']/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((item) => routeFile.test(item)), ...walk("src/lib/level4")]) {
  if (importTypes.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports virtual-silicon-types", importers.length === 0, importers.join(", "));
check("page and component do not import the types, the engine, or a fixture",
  !importTypes.test(pageText)
  && !importTypes.test(componentText)
  && !pageText.includes("capability/engine")
  && !componentText.includes("capability/engine")
  && !pageText.includes("fixtures/")
  && !componentText.includes("fixtures/")
  && !pageText.includes("lib/level4")
  && !componentText.includes("lib/level4"));

check("README has the Aethel Virtual Silicon section", readme.includes("## Aethel Virtual Silicon"));
check("README links the route and the live URL",
  readme.includes("](/workbench/virtual-silicon)")
  && readme.includes("https://shiyan-dap.vercel.app/workbench/virtual-silicon"));
check("README says the architecture is proposed and not yet implemented",
  /proposed architecture, not yet implemented/i.test(readme));

const homeAt = homeText.indexOf('href="/workbench/virtual-silicon"');
const siliconAt = homeText.indexOf("<VerifiedComputeWin");
const universalAt = homeText.indexOf('id="universal-improvement"');
check("homepage links the proposal after the silicon evidence",
  homeText.includes("PROPOSED / NOT YET IMPLEMENTED")
  && siliconAt >= 0
  && homeAt > siliconAt
  && universalAt > homeAt);
check("compute-proof links the proposal and keeps the measured sections",
  proofText.includes('href="/workbench/virtual-silicon"')
  && proofText.includes("PROPOSED / NOT YET IMPLEMENTED")
  && proofText.includes('<BarrierNodeV1Section variant="note"')
  && proofText.includes("<TetrahedralAdaptiveV4Section")
  && proofText.includes("53.61930465698242")
  && proofText.includes("<LicensingNotice")
  && proofText.includes("<WiringStatus"));

check("package script is wired",
  pkg.scripts?.["check:virtual-silicon"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon.ts");

const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const surfaces = [page, component, typesFile, "scripts/check-virtual-silicon.ts", home, proof, readmePath];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}: ${line.trim().slice(0, 180)}`);
  });
}
check("forbidden tier word is absent from the virtual-silicon surfaces", tierHits.length === 0, tierHits.join("\n"));

if (failed) {
  console.log(`FAIL check-virtual-silicon (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon (${n} checks)`);
