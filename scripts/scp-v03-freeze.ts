/** Writes the v0.3 prediction, its SHA-256, and the prereg from training measurements only.
 * Does not read fixtures/capability/adaptive-compute-v03-heldout.json.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/scp-v03-freeze.ts
 */
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { preregDocument } from "../src/lib/capability/adaptive-compute-v03-plan";
import {
  FREEZE_PATH,
  PREDICTION_PATH,
  PREREG_PATH,
  buildPredictionAt,
  sha256Text,
} from "../src/lib/capability/adaptive-compute-v03";
import { canonicalJson } from "../src/lib/capability/self-improvement-evaluator";

const root = resolve(join(import.meta.dirname, ".."));
writeFileSync(join(root, PREREG_PATH), canonicalJson(preregDocument()));
const prediction = canonicalJson(buildPredictionAt(root));
const sha = sha256Text(prediction);
writeFileSync(join(root, PREDICTION_PATH), prediction);
writeFileSync(join(root, FREEZE_PATH), canonicalJson({
  format: "adaptive-compute-v03-freeze",
  prediction_file: PREDICTION_PATH,
  prediction_sha256: sha,
  hash_basis: "SHA-256 of the canonical prediction JSON, including the trailing newline. The held-out measurement file is not an input.",
  held_out_file_not_an_input: "fixtures/capability/adaptive-compute-v03-heldout.json",
}));
const choice = (JSON.parse(prediction) as { classes: Record<string, { strategy: string }> }).classes;
console.log(sha);
for (const [id, item] of Object.entries(choice)) console.log(`${id} ${item.strategy}`);
