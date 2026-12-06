/**
 * AR-3a — AR-3 Amendment A (bounded warm-memory pricing): seal the preregistration, then run the pre-registered
 * experiment twice (the multi-agent system, the two single-agent AR-2 baselines, and the AR-2 fixed arms on the repeated
 * AR-3a sequence) and write the fixture. `--seal-only` writes the sealed preregistration and stops before any run.
 * Run: npm run agent-runtime:ar3a
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { AR3A_FIXTURE_PATH, AR3A_PREREG_PATH, buildAR3AFixture, sealAR3A } from "../src/lib/capability/engine/agent-runtime/demo-ar3a";

const root = join(import.meta.dirname, "..");
const preregFile = join(root, AR3A_PREREG_PATH);
const fixtureFile = join(root, AR3A_FIXTURE_PATH);
const sealed = sealAR3A(root);
mkdirSync(dirname(preregFile), { recursive: true });
if (existsSync(preregFile) && readFileSync(preregFile, "utf8") !== sealed.text) throw new Error("the committed AR-3a preregistration differs from the code; it may not change after sealing");
writeFileSync(preregFile, sealed.text);
console.log("AR-3a preregistration sealed", sealed.hash);
if (process.argv.includes("--seal-only")) process.exit(0);
const built = buildAR3AFixture(root);
if (built.preregText !== sealed.text || built.preregHash !== sealed.hash) throw new Error("AR-3a preregistration changed after it was sealed");
if (existsSync(fixtureFile) && readFileSync(fixtureFile, "utf8") !== built.text) throw new Error("the replay differs from the committed AR-3a fixture; results may not change after the run");
writeFileSync(fixtureFile, built.text);
const f = JSON.parse(built.text) as { verdict: string; fixture_sha256: string; evaluation: { criteria: Record<string, boolean>; primary: Record<string, unknown>; repayment: Record<string, unknown>; pricing: Record<string, unknown> } };
console.log("fixture", f.fixture_sha256);
console.log("primary", JSON.stringify(f.evaluation.primary));
console.log("criteria", JSON.stringify(f.evaluation.criteria));
console.log("pricing", JSON.stringify({ after: f.evaluation.pricing.after, before: f.evaluation.pricing.before, saved: f.evaluation.pricing.saved }));
console.log("break-even repeat", String(f.evaluation.repayment.breakEvenRepeat), "net", String(f.evaluation.repayment.net));
console.log("verdict", f.verdict);
