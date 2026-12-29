import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildResultsProtocolSnapshot } from "../src/lib/autonomous-heterogeneous-compute/m679-results-protocol";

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

// 1. M679 Results Protocol
const snapshot = buildResultsProtocolSnapshot(ROOT);
assertCheck("M679 snapshot builds with entries", snapshot.entries.length >= 15);
assertCheck("M679 customerSavingsStatus boundary", snapshot.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN");

// 2. M680 Product Surface
const wb = readFileSync(path.join(ROOT, "src/app/workbench/page.tsx"), "utf8");
const launch = readFileSync(path.join(ROOT, "src/components/commercial-launch/CommercialLaunchStudioShell.tsx"), "utf8");
const vcw = readFileSync(path.join(ROOT, "src/components/capability/VerifiedComputeWin.tsx"), "utf8");
assertCheck("M680 workbench mounts ProvenResultsSection and disclosure", wb.includes("<ProvenResultsSection />") && wb.includes('title="Research and technical detail"'));
assertCheck("M680 launch mounts ProvenResultsSection and disclosure", launch.includes("<ProvenResultsSection />") && launch.includes('title="Research and technical detail"'));
assertCheck("M679/M680 VerifiedComputeWin classed as simulated", vcw.includes('data-evidence-class="simulated"'));

// 3. M681 README top readability (before ## Trajectory)
const readme = readFileSync(path.join(ROOT, "README.md"), "utf8");
const topEnd = readme.indexOf("## Trajectory");
assertCheck("README has Trajectory section", topEnd > 0);
const readmeTop = readme.slice(0, topEnd);

assertCheck("README top has no milestone codes (M###)", !/\bM\d{3}\b/.test(readmeTop));
assertCheck("README top has no ALL_CAPS status tokens", !/CPU_LIVE|SIMULATION_ONLY|NOT_AVAILABLE|UNMEASURED_UNTIL_CUSTOMER_RUN|STUB_ONLY/.test(readmeTop));
assertCheck("README top has no LaTeX formulas", !readmeTop.includes("$$"));
assertCheck("README top links docs/research-tracks.md and docs/technical-reference.md", readmeTop.includes("docs/research-tracks.md") && readmeTop.includes("docs/technical-reference.md"));
assertCheck("README preserves LICENSE link", readme.includes("](LICENSE)"));

// 4. docs/research-tracks.md and docs/technical-reference.md
const tracksPath = path.join(ROOT, "docs/research-tracks.md");
const techRefPath = path.join(ROOT, "docs/technical-reference.md");
assertCheck("docs/research-tracks.md exists", existsSync(tracksPath));
assertCheck("docs/technical-reference.md exists", existsSync(techRefPath));

const tracks = readFileSync(tracksPath, "utf8");
for (const topic of [
  "LIBXSMM",
  "Memory cost",
  "GPU",
  "Virtual chip",
  "4D-SCP",
  "needs real board",
  "Modeled economics",
  "Customer production cost savings",
  "network effects",
]) {
  assertCheck(`research-tracks covers ${topic}`, tracks.toLowerCase().includes(topic.toLowerCase()));
}

// 5. Banned-term and withdrawn-figure scan across README and new docs
for (const [rel, txt] of [
  ["README.md", readme],
  ["docs/research-tracks.md", tracks],
] as const) {
  assertCheck(`no banned word 'layer' in ${rel}`, !/\blayer\b/i.test(txt));
  assertCheck(`no banned 'diagnos' in ${rel}`, !/diagnos/i.test(txt));
  assertCheck(`no banned 'patient' in ${rel}`, !/\bpatients?\b/i.test(txt));
  assertCheck(`no withdrawn figures in ${rel}`, !/10%\s+cheaper|220-run|220\s+runs/i.test(txt));
}

if (failures > 0) {
  console.error(`M681 launch convergence check FAILED with ${failures} failure(s).`);
  process.exit(1);
}
console.log("M681 launch convergence check PASSED.");
