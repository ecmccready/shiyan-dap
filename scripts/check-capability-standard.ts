/** TEST ONLY. The capability standard stays five separate capabilities, above the plant, with proposed interfaces unwired.
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-capability-standard.ts
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  CAPABILITIES,
  CULTURE,
  EVIDENCE_LEVELS,
  GOVERNS,
  PROPOSED_INTERFACES,
  STACK,
} from "../src/lib/capability/standard";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const capabilityNames = ["Generalization", "Self-improvement", "Transfer", "Autonomy", "Reliability"];
const capabilityAims = [
  "Understand unfamiliar problems.",
  "Improve its own strategies.",
  "Carry knowledge between domains.",
  "Plan and execute.",
  "Know when it is wrong.",
];
const culture = [
  ["Explore", "Do not confuse familiar tasks with general problem-solving."],
  ["Improve", "Never claim improvement without a measured comparison."],
  ["Transfer", "Knowledge must prove itself in its new environment."],
  ["Act responsibly", "Autonomy requires boundaries, permissions, and accountability."],
  ["Verify", "An uncertain result must be identified, not disguised."],
] as const;
const levels = ["Demonstrated", "Reproducible", "Generalized", "Independently validated"];
const interfaces = [
  "CapabilityRegistry",
  "CapabilityEvaluator",
  "CapabilityEvidence",
  "ImprovementGate",
  "TransferGate",
  "AutonomyPolicy",
  "ReliabilityGate",
];

check("Self-improvement stays implemented and names the silicon evaluator",
  CAPABILITIES.find((item) => item.name === "Self-improvement")?.status === "implemented"
  && (CAPABILITIES.find((item) => item.name === "Self-improvement")?.statusNote.includes("operational for the silicon track") ?? false)
  && CAPABILITIES.find((item) => item.name === "Self-improvement")?.links.some((link) => link.href === "/workbench/compute-proof#self-improvement-evaluator") === true);
check("the other four capabilities keep their status",
  CAPABILITIES.find((item) => item.name === "Generalization")?.status === "partial"
  && CAPABILITIES.find((item) => item.name === "Transfer")?.status === "planned"
  && CAPABILITIES.find((item) => item.name === "Autonomy")?.status === "partial"
  && CAPABILITIES.find((item) => item.name === "Reliability")?.status === "partial");
check("capability aims in order", CAPABILITIES.map((item) => item.aim).join("|") === capabilityAims.join("|"));
check("culture principles in order",
  CULTURE.length === culture.length
  && CULTURE.every((item, i) => item.name === culture[i]![0] && item.principle === culture[i]![1]));
check("evidence levels in order", EVIDENCE_LEVELS.map((item) => item.name).join("|") === levels.join("|"));
check("each evidence level has a one-line definition",
  EVIDENCE_LEVELS.every((item) => item.definition.length > 0 && !item.definition.includes("\n")));
check("nothing has reached Independently validated",
  EVIDENCE_LEVELS.some((item) => item.name === "Independently validated" && item.current.includes("Nothing has reached Independently validated")));
check("seven interfaces in order", PROPOSED_INTERFACES.map((item) => item.name).join("|") === interfaces.join("|"));
check("CapabilityEvaluator and ImprovementGate are implemented for Self-improvement only",
  PROPOSED_INTERFACES.filter((item) => item.name === "CapabilityEvaluator" || item.name === "ImprovementGate")
    .every((item) => item.status === "implemented (Self-improvement only)")
  && PROPOSED_INTERFACES.filter((item) => item.name === "CapabilityEvaluator" || item.name === "ImprovementGate").length === 2);
check("the other five interfaces stay proposed",
  PROPOSED_INTERFACES.filter((item) => item.name !== "CapabilityEvaluator" && item.name !== "ImprovementGate")
    .every((item) => item.status === "proposed")
  && PROPOSED_INTERFACES.filter((item) => item.status === "proposed").length === 5);
check("every interface has one responsibility", PROPOSED_INTERFACES.every((item) => item.responsibility.length > 0 && !item.responsibility.includes("\n")));
check("governing statement names the Level 4 plant",
  GOVERNS.includes("does not replace the Level 4 plant") && GOVERNS.includes("evaluates and governs"));
check("stack is labeled conceptual", STACK.length === 5 && read("src/lib/capability/standard.ts").includes("Conceptual, not a claim that every part is already implemented."));

const page = "src/app/workbench/capability-standard/page.tsx";
const pageText = read(page);
for (const token of ["CAPABILITIES.map", "CULTURE.map", "EVIDENCE_LEVELS.map", "PROPOSED_INTERFACES.map", "STACK.map", "{GOVERNS}", "{PROPOSED_BADGE}", "{STACK_LABEL}"]) {
  check(`page renders ${token}`, pageText.includes(token));
}
check("page does not reorder the lists", !/CAPABILITIES\.(slice|sort|reverse|toSorted)|CULTURE\.(slice|sort|reverse|toSorted)|EVIDENCE_LEVELS\.(slice|sort|reverse|toSorted)|PROPOSED_INTERFACES\.(slice|sort|reverse|toSorted)/.test(pageText));
check("page does not import proposed interfaces", !/from\s+["'][^"']*proposed-interfaces["']/.test(pageText));

const surfaces = [
  "src/app/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  page,
];
for (const rel of surfaces) {
  check(`${rel} carries the governing statement`, read(rel).includes("{GOVERNS}") || read(rel).includes("does not replace the Level 4 plant"));
}
check("README carries the governing statement", read("README.md").includes("does not replace the Level 4 plant"));
check("README names the standard", read("README.md").includes("Aethel Node Capability & Evidence Standard v1.0"));
check("homepage links the standard", read("src/app/page.tsx").includes('href="/workbench/capability-standard"'));
check("compute-proof links the standard", read("src/app/workbench/compute-proof/page.tsx").includes('href="/workbench/capability-standard"'));

const score = /intelligence score|capability score|overall score/i;
const scanned = [
  "src/lib/capability/standard.ts",
  "src/lib/capability/proposed-interfaces.ts",
  page,
  "src/app/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  "README.md",
];
const scoreHits = scanned.filter((rel) => score.test(read(rel)));
check("no combined score phrasing", scoreHits.length === 0, scoreHits.join(", "));

const typesFile = "src/lib/capability/proposed-interfaces.ts";
check("proposed interfaces file exists", existsSync(join(root, typesFile)));
const typesText = read(typesFile);
check("types file says proposed and unimplemented",
  /proposed and unimplemented/i.test(typesText));
for (const name of interfaces) check(`types file names ${name}`, typesText.includes(`interface ${name}`));
check("types file has no runtime export", !/\bexport const\b|\bexport function\b|\bexport class\b/.test(typesText));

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

const importProposed = /from\s+["'][^"']*proposed-interfaces["']|import\s*\(\s*["'][^"']*proposed-interfaces["']|require\s*\(\s*["'][^"']*proposed-interfaces["']/;
const importers: string[] = [];
for (const rel of [...walk("src/app"), ...walk("src/lib/level4")]) {
  if (importProposed.test(read(rel))) importers.push(rel);
}
check("proposed interfaces are not imported by a route or the Level 4 plant", importers.length === 0, importers.join(", "));

check("Wiring status remains on the pilot page", read("src/app/workbench/pilot/page.tsx").includes("<WiringStatus"));
check("Wiring status remains on compute-proof", read("src/app/workbench/compute-proof/page.tsx").includes("<WiringStatus"));
check("Wiring status heading remains", read("src/components/ProofToPilot.tsx").includes(">Wiring status<"));

if (failed) process.exit(1);
console.log(`PASS check-capability-standard (${n} checks)`);
