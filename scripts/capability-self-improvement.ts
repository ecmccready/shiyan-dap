/** Regenerates the Self-improvement evaluator fixtures from committed evidence.
 * Deterministic. Does not simulate, and does not tune on seeds 9 or 13.
 * Power is needs real board.
 *
 * Run: npm run capability:self-improvement
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  FIXTURE_PATH,
  NEGATIVE_FIXTURE_PATH,
  buildSelfImprovementFixtures,
} from "../src/lib/capability/self-improvement-evaluator";

const root = resolve(join(import.meta.dirname, ".."));
const built = buildSelfImprovementFixtures(root);
mkdirSync(dirname(join(root, FIXTURE_PATH)), { recursive: true });
writeFileSync(join(root, FIXTURE_PATH), built.real);
writeFileSync(join(root, NEGATIVE_FIXTURE_PATH), built.negative);
const real = built.realReport;
console.log(`${real.verdict} ${real.candidate.strategy} ${real.run_mode}`);
console.log(real.reason);
console.log(`wrote ${FIXTURE_PATH}`);
console.log(`wrote ${NEGATIVE_FIXTURE_PATH}`);
