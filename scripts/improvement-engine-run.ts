/**
 * Deterministic recomputation of the improvement-engine snapshot.
 * Run: npm run engine:run
 * Pass --freeze to write the example plan before the snapshot. The plan is not executed.
 */
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PLAN_PATH, SNAPSHOT_PATH } from "../src/lib/capability/engine/constants";
import { loadEvidence } from "../src/lib/capability/engine/evidence";
import { freezePlan } from "../src/lib/capability/engine/experiment-planner";
import { buildSnapshot } from "../src/lib/capability/engine/snapshot";
import { buildSystemModel } from "../src/lib/capability/engine/system-model";

const root = resolve(join(import.meta.dirname, ".."));
const freeze = process.argv.includes("--freeze");
if (freeze) {
  const evidence = loadEvidence(root);
  const model = buildSystemModel(evidence);
  const plan = freezePlan(root, evidence, model, PLAN_PATH);
  console.log(`froze ${plan.path} ${plan.plan_sha256}`);
}
const snapshot = buildSnapshot(root);
writeFileSync(join(root, SNAPSHOT_PATH), snapshot.text, "utf8");
console.log(`wrote ${SNAPSHOT_PATH}`);
console.log(`snapshot_sha256 ${snapshot.snapshot_sha256}`);
