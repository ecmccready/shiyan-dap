/**
 * Regenerates src/components/capability/improvement-runtime-air2a-data.ts from the AIR-2A fixtures (and AIR-2's committed evaluation, read-only) (no measurement).
 * Run: npm run improvement-runtime:air2a:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AIR2A_FIXTURE_PATH, AIR2A_P1_PATH, AIR2A_PREREG_PATH } from "../src/lib/capability/engine/improvement-runtime/protocol-air2a";
import { AIR2A_VIEW_PATH, air2aViewFile } from "../src/lib/capability/engine/improvement-runtime/view-air2a";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
writeFileSync(join(root, AIR2A_VIEW_PATH), air2aViewFile(read(AIR2A_FIXTURE_PATH), read(AIR2A_P1_PATH), read(AIR2A_PREREG_PATH), read("fixtures/capability/air-2.json")));
console.log(`wrote ${AIR2A_VIEW_PATH}`);
