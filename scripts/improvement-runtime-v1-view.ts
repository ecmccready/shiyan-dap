/**
 * Regenerates src/components/capability/improvement-runtime-v1-data.ts from the AIR-1 fixtures (no measurement).
 * Run: npm run improvement-runtime:v1:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AIR1_FIXTURE_PATH, AIR1_P1_PATH, AIR1_PREREG_PATH } from "../src/lib/capability/engine/improvement-runtime/protocol-air1";
import { AIR1_VIEW_PATH, air1ViewFile } from "../src/lib/capability/engine/improvement-runtime/view-air1";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
writeFileSync(join(root, AIR1_VIEW_PATH), air1ViewFile(read(AIR1_FIXTURE_PATH), read(AIR1_P1_PATH), read(AIR1_PREREG_PATH)));
console.log(`wrote ${AIR1_VIEW_PATH}`);
