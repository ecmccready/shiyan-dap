/**
 * Regenerates src/components/capability/improvement-runtime-air2-data.ts from the AIR-2 fixtures (no measurement).
 * Run: npm run improvement-runtime:air2:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AIR2_FIXTURE_PATH, AIR2_P1_PATH, AIR2_PREREG_PATH } from "../src/lib/capability/engine/improvement-runtime/protocol-air2";
import { AIR2_VIEW_PATH, air2ViewFile } from "../src/lib/capability/engine/improvement-runtime/view-air2";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
writeFileSync(join(root, AIR2_VIEW_PATH), air2ViewFile(read(AIR2_FIXTURE_PATH), read(AIR2_P1_PATH), read(AIR2_PREREG_PATH)));
console.log(`wrote ${AIR2_VIEW_PATH}`);
