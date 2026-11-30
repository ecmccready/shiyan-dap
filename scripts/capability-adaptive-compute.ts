/** Regenerates the adaptive-compute evidence fixture from committed measurements.
 * Deterministic. Does not simulate, and does not tune on seeds 9 or 13.
 * Power is needs real board.
 *
 * Run: npm run capability:adaptive-compute
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { FIXTURE_PATH, buildAdaptiveComputeFixture } from "../src/lib/capability/adaptive-compute-controller";

const root = resolve(join(import.meta.dirname, ".."));
const built = buildAdaptiveComputeFixture(root);
mkdirSync(dirname(join(root, FIXTURE_PATH)), { recursive: true });
writeFileSync(join(root, FIXTURE_PATH), built.text);
const report = built.report;
console.log(`${report.verdict} ${report.run_mode}`);
console.log(report.reason);
console.log(`prediction_sha256 ${report.prediction_sha256}`);
for (const item of report.criteria) console.log(item.readme);
console.log(`wrote ${FIXTURE_PATH}`);
