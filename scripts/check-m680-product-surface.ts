import { readFileSync } from "node:fs";
import path from "node:path";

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

const wb = readFileSync(path.join(ROOT, "src/app/workbench/page.tsx"), "utf8");
const proven = readFileSync(path.join(ROOT, "src/components/commercial/ProvenResultsSection.tsx"), "utf8");
const launch = readFileSync(path.join(ROOT, "src/components/commercial-launch/CommercialLaunchStudioShell.tsx"), "utf8");
const front = readFileSync(path.join(ROOT, "src/components/front/FrontSections.tsx"), "utf8");

assertCheck(
  "workbench opens with 5-step customer workflow",
  wb.includes("1. Bring a workload") &&
    wb.includes("2. See its baseline") &&
    wb.includes("3. Try improvements") &&
    wb.includes("4. Check the proof") &&
    wb.includes("5. Keep or revert")
);
assertCheck("workbench renders CustomerWorkloadRunner and ProvenResultsSection", wb.includes("<CustomerWorkloadRunner />") && wb.includes("<ProvenResultsSection />"));
assertCheck(
  "workbench collapses research panels under Research and technical detail",
  wb.includes('title="Research and technical detail"') &&
    wb.includes("<WorkbenchEmergentCockpitPanel />") &&
    wb.includes("<VirtualGpuTrajectoryStudioMount />")
);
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
  ["src/app/workbench/page.tsx", wb],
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
