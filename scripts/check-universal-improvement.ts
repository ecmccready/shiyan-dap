/** TEST ONLY. The Universal Improvement Engine stays proposed, static, and unwired from production routes and Level 4.
 * Run: npm run check:universal-improvement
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

const page = "src/app/workbench/universal-improvement/page.tsx";
const typesFile = "src/lib/capability/universal-interfaces.ts";
const pageText = read(page);
const typesText = read(typesFile);
const home = read("src/app/page.tsx");
const proof = read("src/app/workbench/compute-proof/page.tsx");
const readme = read("README.md");
const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };

const stages = ["Know", "Know How", "Show", "Do", "Learn"];
const modules = [
  "SystemModel",
  "CounterfactualEngine",
  "ExperimentPlanner",
  "ExperienceGraph",
  "TransferEvaluator",
];
const badge = "MINIMAL READ-ONLY RESEARCH IMPLEMENTATION";

check("page exists", existsSync(join(root, page)));
check("page is a server component", !pageText.includes('"use client"') && !pageText.includes("'use client'"));
check("five stages in order", pageText.includes("Know · Know How · Show · Do · Learn"));
for (const stage of stages) {
  check(`page names stage ${stage}`, new RegExp(`<h3[^>]*>[\\s\\S]*?${stage}[\\s\\S]*?</h3>`).test(pageText));
}
check("five research implementation badges", pageText.split(badge).length - 1 === 5);
check("old proposed badge is not used for these modules", !pageText.includes("PROPOSED / NOT YET IMPLEMENTED"));
for (const name of modules) {
  const at = pageText.indexOf(`>${name}<`);
  const badgeAt = at >= 0 ? pageText.indexOf(badge, at) : -1;
  check(`module ${name} is a minimal read-only research implementation`, at >= 0 && badgeAt > at && badgeAt - at < 500);
}
check("mechanism view is on the page", pageText.includes("ImprovementMechanism") && pageText.includes('id="improvement-mechanism"'));
check("promotion rule", pageText.includes("Promote(r) = C ∧ P ∧ R ∧ G"));
check("promotion conditions",
  pageText.includes("C = correctness holds")
  && pageText.includes("P = performance improvement demonstrated")
  && pageText.includes("R = reproducibility met")
  && pageText.includes("G = governance/safety pass")
  && pageText.includes("If any condition fails, the result does not become trusted experience."));
check("does not write into Level 4", pageText.includes("does not write into Level 4"));
check("learning flywheel",
  pageText.includes("Know → Know How → Show → Do → Learn → back")
  && pageText.includes("Only promoted results become trusted experience."));
const transferFixture = JSON.parse(read("fixtures/capability/transfer-silicon-to-robotics-v1.json")) as { verdict: string; page_statement: string; proof_note: string };
const transferPrereg = JSON.parse(read("fixtures/capability/transfer-silicon-to-robotics-v1-prereg.json")) as { statements: Record<string, string>; proof_notes: Record<string, string> };
check("page renders the transfer result", pageText.includes("SiliconRoboticsTransfer"));
check("statement matches the frozen sentence for the verdict", transferFixture.page_statement === transferPrereg.statements[transferFixture.verdict]);
check("proof note matches the frozen sentence for the verdict", transferFixture.proof_note === transferPrereg.proof_notes[transferFixture.verdict]);
check("page does not say transfer has been demonstrated", !/transfer has been demonstrated/i.test(pageText));
check("a retained result is first evidence and not general proof",
  transferFixture.verdict !== "RETAINED"
  || (transferFixture.page_statement.includes("first evidence") && transferFixture.page_statement.includes("not proof of general cross-domain transfer")));
check("a rejected result says transfer was not demonstrated",
  transferFixture.verdict !== "REJECTED" || transferFixture.page_statement.includes("was not demonstrated"));
check("page does not claim the modules are implemented", !/modules are implemented/i.test(pageText));
check("page names the minimal read-only research implementation", /minimal read-only research implementation/i.test(pageText));
check("state model is on the page", pageText.includes("S_t = (x_t, u_t, y_t, c_t, e_t)"));
const importTypes = /from\s+["'][^"']*universal-interfaces["']|import\s*\(\s*["'][^"']*universal-interfaces["']|require\s*\(\s*["'][^"']*universal-interfaces["']/;
check("page does not import the types file", !importTypes.test(pageText));

check("types file names the minimal read-only research implementation", /minimal read-only research implementation/i.test(typesText));
check("types file keeps the status literal compatible", /status: "proposed"/.test(typesText));
check("types file says no runtime wiring into production routes or Level 4",
  /no runtime wiring into production routes or Level 4/i.test(typesText));
check("state tuple type", /export type StateTuple\b/.test(typesText)
  && ["x_t", "u_t", "y_t", "c_t", "e_t"].every((field) => typesText.includes(`readonly ${field}:`)));
check("promotion-rule type", /export type PromotionRule\b/.test(typesText)
  && ["C", "P", "R", "G"].every((field) => typesText.includes(`readonly ${field}:`)));
for (const name of modules) check(`types file names ${name}`, typesText.includes(`export interface ${name}`));
check("types file has no runtime export", !/\bexport const\b|\bexport function\b|\bexport class\b|\bexport default\b/.test(typesText));
const typesCode = typesText.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
check("types file has no function or class", !/\bfunction\b|\bclass\b/.test(typesCode));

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

const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((rel) => routeFile.test(rel)), ...walk("src/lib/level4")]) {
  if (importTypes.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports universal-interfaces", importers.length === 0, importers.join(", "));

const homeAt = home.indexOf('id="universal-improvement"');
const doorAt = home.indexOf("<SemiconductorDoor");
check("homepage section follows the silicon door", doorAt >= 0 && homeAt > doorAt);
check("homepage links the page", home.includes('href="/workbench/universal-improvement"'));
check("compute-proof links the page", proof.includes('href="/workbench/universal-improvement"') && proof.includes('data-universal-improvement'));
check("readme section title", readme.includes("## Aethel Node — Universal Improvement Engine"));
check("readme points at the page and states the moat",
  readme.includes("(/workbench/universal-improvement)")
  && readme.includes("The moat is the ability to discover, validate, and deploy improvements across different kinds of systems, not the chip optimization itself."));
check("domain menu lists the page", read("src/lib/domains/groups.ts").includes('href: "/workbench/universal-improvement"'));
check("workbench header lists the page", read("src/components/SiteHeader.tsx").includes("<DomainsDropdown") && read("src/lib/domains/groups.ts").includes('href: "/workbench/universal-improvement"'));
check("package script is wired", pkg.scripts?.["check:universal-improvement"]?.includes("scripts/check-universal-improvement.ts") === true);

/** Whole-word form of the forbidden tier word, built so this script does not spell it. */
const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  page,
  typesFile,
  "src/app/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  "src/components/AdaptiveModelDiscovery.tsx",
  "src/app/workbench/robotics/page.tsx",
  "README.md",
  "src/lib/domains/groups.ts",
  "src/components/SiteHeader.tsx",
  "package.json",
  "scripts/check-domain-rank.ts",
  "scripts/check-proof-to-pilot.ts",
  "scripts/check-universal-improvement.ts",
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, i) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 180)}`);
  });
}
check("forbidden tier word is absent from the new and edited surfaces", tierHits.length === 0, tierHits.join("\n"));

if (failed) process.exit(1);
console.log(`PASS check-universal-improvement (${n} checks)`);
