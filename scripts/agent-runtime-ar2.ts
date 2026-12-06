/**
 * AR-2 — Autonomous Agent Intelligence: seal the preregistration, then run the pre-registered experiment twice
 * (adaptive agents and the three fixed-execution baselines on the seven unseen workloads) and write the fixture.
 * `--seal-only` writes the sealed preregistration and stops before any run.
 * Run: npm run agent-runtime:ar2
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { AR2_FIXTURE_PATH, AR2_PREREG_PATH, buildAR2Fixture, sealAR2 } from "../src/lib/capability/engine/agent-runtime/demo-ar2";

const root = join(import.meta.dirname, "..");
const sealed = sealAR2(root);
const preregFile = join(root, AR2_PREREG_PATH);
mkdirSync(dirname(preregFile), { recursive: true });
if (existsSync(preregFile) && readFileSync(preregFile, "utf8") !== sealed.text) throw new Error("the committed AR-2 preregistration differs from the code; it may not change after sealing");
writeFileSync(preregFile, sealed.text);
console.log("AR-2 preregistration sealed", sealed.hash);
if (process.argv.includes("--seal-only")) process.exit(0);
const built = buildAR2Fixture(root);
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) throw new Error("AR-2 preregistration changed after it was sealed");
writeFileSync(join(root, AR2_FIXTURE_PATH), built.text);
const f = JSON.parse(built.text) as { verdict: string; fixture_sha256: string; evaluation: { criteria: Record<string, boolean>; primary: Record<string, unknown> }; ledger: { adaptive: { byComponent: { component: string; totalOps: number; memoryOps: number; numerator: number }[]; total: { numerator: number } } } };
console.log("fixture", f.fixture_sha256);
for (const item of f.ledger.adaptive.byComponent) console.log(`  ${item.component}: ${item.totalOps} ops (${item.memoryOps} memory) = ${item.numerator}`);
console.log("  adaptive total", f.ledger.adaptive.total.numerator);
console.log("primary", JSON.stringify(f.evaluation.primary));
console.log("criteria", JSON.stringify(f.evaluation.criteria));
console.log("verdict", f.verdict);
