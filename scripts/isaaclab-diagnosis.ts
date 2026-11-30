/**
 * Write the look-back diagnosis from the depth-8 prereg.
 * Does not roll out the confirmation seed.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 *
 * Run: npm run isaaclab:diagnosis
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { renderIsaacDiagnosis } from "../src/lib/trajectory/isaaclab-diagnosis";

const root = resolve(join(import.meta.dirname, ".."));
const depth8 = readFileSync(join(root, "fixtures/trajectory/isaaclab-prereg.json"), "utf8");
const followup = readFileSync(join(root, "fixtures/trajectory/isaaclab-followup-prereg.json"), "utf8");
const evidencePath = join(root, "fixtures/trajectory/isaaclab-followup-evidence.json");
const evidenceText = existsSync(evidencePath) ? readFileSync(evidencePath, "utf8") : undefined;
const markdown = renderIsaacDiagnosis(depth8, followup, evidenceText);
const out = join(root, "docs/isaaclab-lookback-diagnosis.md");
writeFileSync(out, markdown);
console.log(`wrote ${out} (${markdown.length} bytes)`);
