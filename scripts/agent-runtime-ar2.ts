/**
 * AR-2 — Autonomous Agent Intelligence: seal the preregistration, then run the pre-registered experiment twice
 * (adaptive agents and the three fixed-execution baselines on the seven unseen workloads) and write the fixture and
 * the page data. `--seal-only` writes the sealed preregistration and stops before any run.
 * After the run, the sealed engine files carry declared, type-only amendments (amendment-ar2.ts); the replay then runs
 * the exact sealed tree of the seal commit and must reproduce the committed fixture byte for byte.
 * Run: npm run agent-runtime:ar2
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { AMENDMENTS_AR2 } from "../src/lib/capability/engine/agent-runtime/amendment-ar2";
import { AR2_FIXTURE_PATH, AR2_PREREG_PATH, buildAR2Fixture, sealAR2 } from "../src/lib/capability/engine/agent-runtime/demo-ar2";
import { AR2_VIEW_PATH, ar2ViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar2";
import { replaySealedTree, sealedState } from "./agent-runtime-ar2-replay";

const root = join(import.meta.dirname, "..");
const preregFile = join(root, AR2_PREREG_PATH);
const fixtureFile = join(root, AR2_FIXTURE_PATH);
const state = existsSync(fixtureFile) ? sealedState(root) : null;
let fixtureText: string;
let preregText: string;
if (state && state.amended) {
  if (!state.ok) throw new Error(`sealed AR-2 files changed beyond the declared type-only amendments: ${state.files.filter((item) => !item.amendedTextMatches || !item.emittedIdentical).map((item) => item.file).join(", ")}`);
  console.log(`sealed files carry ${AMENDMENTS_AR2.length} declared type-only amendment(s); replaying the exact sealed tree of the seal commit`);
  fixtureText = replaySealedTree(root);
  preregText = readFileSync(preregFile, "utf8");
  if (fixtureText !== readFileSync(fixtureFile, "utf8")) throw new Error("the sealed-tree replay differs from the committed AR-2 fixture");
  console.log("sealed-tree replay reproduced the committed fixture byte for byte");
} else {
  const sealed = sealAR2(root);
  mkdirSync(dirname(preregFile), { recursive: true });
  if (existsSync(preregFile) && readFileSync(preregFile, "utf8") !== sealed.text) throw new Error("the committed AR-2 preregistration differs from the code; it may not change after sealing");
  writeFileSync(preregFile, sealed.text);
  console.log("AR-2 preregistration sealed", sealed.hash);
  if (process.argv.includes("--seal-only")) process.exit(0);
  const built = buildAR2Fixture(root);
  if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) throw new Error("AR-2 preregistration changed after it was sealed");
  if (existsSync(fixtureFile) && readFileSync(fixtureFile, "utf8") !== built.text) throw new Error("the replay differs from the committed AR-2 fixture; results may not change after the run");
  writeFileSync(fixtureFile, built.text);
  fixtureText = built.text;
  preregText = sealed.text;
}
writeFileSync(join(root, AR2_VIEW_PATH), ar2ViewFile(fixtureText, preregText));
const f = JSON.parse(fixtureText) as { verdict: string; fixture_sha256: string; evaluation: { criteria: Record<string, boolean>; primary: Record<string, unknown> }; ledger: { adaptive: { byComponent: { component: string; totalOps: number; memoryOps: number; numerator: number }[]; total: { numerator: number } } } };
console.log("fixture", f.fixture_sha256);
for (const item of f.ledger.adaptive.byComponent) console.log(`  ${item.component}: ${item.totalOps} ops (${item.memoryOps} memory) = ${item.numerator}`);
console.log("  adaptive total", f.ledger.adaptive.total.numerator);
console.log("primary", JSON.stringify(f.evaluation.primary));
console.log("criteria", JSON.stringify(f.evaluation.criteria));
console.log("verdict", f.verdict);
