/** Regenerates the v0.3 adaptive-compute evidence fixture from committed measurements.
 * Does not re-simulate. Does not tune on seeds 9, 13, 31, 35, 53, or 59.
 * Power is needs real board.
 *
 * Run: npm run capability:adaptive-compute-v03
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { FIXTURE_PATH, buildAdaptiveComputeV03Fixture } from "../src/lib/capability/adaptive-compute-v03";

const root = resolve(join(import.meta.dirname, ".."));
const built = buildAdaptiveComputeV03Fixture(root);
mkdirSync(dirname(join(root, FIXTURE_PATH)), { recursive: true });
writeFileSync(join(root, FIXTURE_PATH), built.text);
const report = built.report;
console.log(`${report.verdict} ${report.run_mode}`);
console.log(report.reason);
console.log(`prediction_sha256 ${report.prediction_sha256}`);
console.log(`best ${report.suite.best_fixed.label} ${report.suite.best_fixed.wall_us_6}`);
console.log(`adaptive ${report.suite.adaptive_wall_us_6} improvement ${report.suite.improvement_us_6}`);
for (const item of report.criteria) console.log(item.readme);
console.log(`wrote ${FIXTURE_PATH}`);
