/**
 * Regenerates src/components/capability/agent-runtime-ar61-data.ts from the AR-6.1 fixtures (no measurement).
 * Run: npm run agent-runtime:ar6.1:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AR61_CALIBRATION_PATH, AR61_FIXTURE_PATH, AR61_P1_PATH, AR61_PREREG_PATH } from "../src/lib/capability/engine/agent-runtime/demo-ar61";
import { AR61_VIEW_PATH, ar61ViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar61";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
writeFileSync(join(root, AR61_VIEW_PATH), ar61ViewFile(read(AR61_FIXTURE_PATH), read(AR61_PREREG_PATH), read(AR61_CALIBRATION_PATH), read(AR61_P1_PATH)));
console.log(`wrote ${AR61_VIEW_PATH}`);
