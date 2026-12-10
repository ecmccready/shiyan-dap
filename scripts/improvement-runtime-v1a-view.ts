/**
 * Regenerates src/components/capability/improvement-runtime-v1a-data.ts from the AIR-1A fixtures (no measurement).
 * Run: npm run improvement-runtime:v1a:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AIR1A_FIXTURE_PATH, AIR1A_P1_PATH, AIR1A_PREREG_PATH } from "../src/lib/capability/engine/improvement-runtime/protocol-air1a";
import { AIR1A_VIEW_PATH, air1aViewFile } from "../src/lib/capability/engine/improvement-runtime/view-air1a";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
writeFileSync(join(root, AIR1A_VIEW_PATH), air1aViewFile(read(AIR1A_FIXTURE_PATH), read(AIR1A_P1_PATH), read(AIR1A_PREREG_PATH)));
console.log(`wrote ${AIR1A_VIEW_PATH}`);
