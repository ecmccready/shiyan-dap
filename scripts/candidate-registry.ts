/**
 * Seal the candidate-model registry from the shared discovery run.
 * Run: npm run discovery:registry
 */
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { REGISTRY_PATH, buildRegistry } from "../src/lib/capability/engine/candidate-model-registry";

const root = resolve(join(import.meta.dirname, ".."));
const built = buildRegistry(root);
writeFileSync(join(root, REGISTRY_PATH), built.text);
const parsed = JSON.parse(built.text) as { registry_sha256: string; models: { id: string; domain: string; verdict: string; model_hash: string }[] };
console.log(JSON.stringify({
  wrote: REGISTRY_PATH,
  registry_sha256: parsed.registry_sha256,
  models: parsed.models.map((model) => ({ id: model.id, domain: model.domain, verdict: model.verdict, model_hash: model.model_hash })),
}, null, 2));
