/**
 * Agent Runtime milestone (AR-1), the software milestone after V1.4: seal the preregistration, then run the
 * pre-registered Workspace A plan (two agents, fresh seeds) twice, and write the fixture and the page data.
 * `--seal-only` writes the sealed preregistration and stops before any run.
 * Run: npm run agent-runtime:demo
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { AR1_FIXTURE_PATH, AR1_PREREG_PATH, AR1_VIEW_PATH, ar1ViewFile, buildAR1Fixture, sealAR1 } from "../src/lib/capability/engine/agent-runtime/demo-ar1";

const root = join(import.meta.dirname, "..");
const sealed = sealAR1();
const preregFile = join(root, AR1_PREREG_PATH);
mkdirSync(dirname(preregFile), { recursive: true });
if (existsSync(preregFile) && readFileSync(preregFile, "utf8") !== sealed.text) throw new Error("the committed AR-1 preregistration differs from the code; it may not change after sealing");
writeFileSync(preregFile, sealed.text);
console.log("AR-1 preregistration sealed", sealed.hash);
if (process.argv.includes("--seal-only")) process.exit(0);
const built = buildAR1Fixture();
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) throw new Error("AR-1 preregistration changed after it was sealed");
writeFileSync(join(root, AR1_FIXTURE_PATH), built.text);
writeFileSync(join(root, AR1_VIEW_PATH), ar1ViewFile(built.text));
const f = JSON.parse(built.text) as { verdict: string; fixture_sha256: string; summary: { statement: string }; ledger: { byComponent: { component: string; totalOps: number; memoryOps: number; numerator: number }[]; total: { numerator: number } }; evaluation: { criteria: Record<string, boolean> } };
console.log("fixture", f.fixture_sha256);
for (const item of f.ledger.byComponent) console.log(`  ${item.component}: ${item.totalOps} ops (${item.memoryOps} memory) = ${item.numerator}`);
console.log("  total", f.ledger.total.numerator);
console.log("criteria", JSON.stringify(f.evaluation.criteria));
console.log(f.summary.statement);
console.log("verdict", f.verdict);
