import { readFileSync } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
let failures = 0;

function assertCheck(name: string, cond: boolean, detail?: string): void {
  if (!cond) {
    failures += 1;
    console.error(`FAIL [${name}]: ${detail ?? "assertion failed"}`);
  } else {
    console.log(`PASS [${name}]`);
  }
}

function read(rel: string): string {
  return readFileSync(path.join(ROOT, rel), "utf8");
}

const wb = read("src/app/workbench/page.tsx");
const layout = read("src/app/workbench/layout.tsx");
const intro = read("src/components/commercial/WorkbenchProductIntro.tsx");
const gate = read("src/components/commercial/WorkbenchIndexOnly.tsx");
const proven = read("src/components/commercial/ProvenResultsSection.tsx");
const launch = read("src/components/commercial-launch/CommercialLaunchStudioShell.tsx");
const front = read("src/components/front/FrontSections.tsx");

// src/app/workbench/page.tsx is named by leftover OPEN_PR_FILES lists in the M249/M250 CI checks,
// so the product surface is composed through the /workbench layout and the page stays identical to main.
let mainPage: string | null = null;
try {
  mainPage = execFileSync("git", ["show", "origin/main:src/app/workbench/page.tsx"], { cwd: ROOT, encoding: "utf8" });
} catch {
  mainPage = null;
}
if (mainPage === null) {
  console.log("SKIP [workbench page identical to origin/main]: origin/main not available");
} else {
  assertCheck("workbench page identical to origin/main (pinned by M249/M250 checks)", wb === mainPage);
}
assertCheck("workbench page does not mount the product surface directly", !wb.includes("ProvenResultsSection") && !wb.includes("CalmDisclosure"));

assertCheck(
  "workbench layout renders intro before the page and proven results after it, gated to /workbench",
  layout.includes("<WorkbenchIndexOnly placement=\"top\">") &&
    layout.includes("<WorkbenchProductIntro />") &&
    layout.includes("<WorkbenchIndexOnly placement=\"bottom\">") &&
    layout.includes("<ProvenResultsSection />") &&
    layout.indexOf("<WorkbenchProductIntro />") < layout.indexOf("{children}") &&
    layout.indexOf("{children}") < layout.indexOf("<ProvenResultsSection />")
);
assertCheck("route gate only renders on the /workbench index", gate.includes('pathname !== "/workbench"'));

assertCheck(
  "workbench opens with 5-step customer workflow",
  intro.includes("1. Bring a workload") &&
    intro.includes("2. See its baseline") &&
    intro.includes("3. Try improvements") &&
    intro.includes("4. Check the proof") &&
    intro.includes("5. Keep whichever version is better")
);
assertCheck(
  "intro leads with bring, test, proof, keep the better version",
  intro.includes("Bring a workload. We test it. You see the proof.") &&
    intro.includes("keep whichever version is") &&
    intro.includes('href="#run-your-workload"') &&
    intro.includes('href="#proven-results"')
);
assertCheck("workbench page still renders CustomerWorkloadRunner", wb.includes("<CustomerWorkloadRunner />"));
assertCheck("launch renders ProvenResultsSection and Research and technical detail disclosure", launch.includes("<ProvenResultsSection />") && launch.includes('title="Research and technical detail"'));
assertCheck("front page component links to /workbench#proven-results", front.includes('href="/workbench#proven-results"'));

assertCheck(
  "ProvenResultsSection uses M679 registry and separates classes",
  proven.includes("buildResultsProtocolSnapshot") &&
    proven.includes("Measured wins") &&
    proven.includes("Measured, no win") &&
    proven.includes("Modeled and simulated evidence") &&
    proven.includes("Not measured yet")
);
const provenNorm = proven.replace(/\s+/g, " ");
assertCheck(
  "ProvenResultsSection states verified experience and no customer network effect yet",
  provenNorm.includes("no measured customer network effect") &&
    provenNorm.includes("did not yet pay for itself") &&
    provenNorm.includes("docs/research-tracks.md")
);

for (const [rel, txt] of [
  ["src/components/commercial/ProvenResultsSection.tsx", proven],
  ["src/components/commercial/WorkbenchProductIntro.tsx", intro],
  ["src/components/commercial/WorkbenchIndexOnly.tsx", gate],
  ["src/app/workbench/layout.tsx", layout],
  ["src/components/commercial-launch/CommercialLaunchStudioShell.tsx", launch],
  ["src/components/front/FrontSections.tsx", front],
] as const) {
  assertCheck(`no banned word 'layer' in ${rel}`, !/\blayer\b/i.test(txt));
  assertCheck(`no banned 'diagnos' in ${rel}`, !/diagnos/i.test(txt));
  assertCheck(`no banned 'patient' in ${rel}`, !/\bpatients?\b/i.test(txt));
  assertCheck(`no TypeScript 'any' in ${rel}`, !/:\s*any\b|as\s+any\b|<any>/.test(txt));
  assertCheck(`no withdrawn figures in ${rel}`, !/10%\s+cheaper|220-run|220\s+runs/i.test(txt));
}

if (failures > 0) {
  console.error(`M680 product surface check FAILED with ${failures} failure(s).`);
  process.exit(1);
}
console.log("M680 product surface check PASSED.");
