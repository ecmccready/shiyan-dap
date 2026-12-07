/**
 * Regenerates src/components/capability/agent-runtime-ar6-data.ts from the AR-6 fixtures (no measurement).
 * Run: npm run agent-runtime:ar6:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AR6_CALIBRATION_PATH, AR6_FIXTURE_PATH, AR6_P1_PATH, AR6_PREREG_PATH } from "../src/lib/capability/engine/agent-runtime/demo-ar6";
import { AR6_VIEW_PATH, ar6ViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar6";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
writeFileSync(join(root, AR6_VIEW_PATH), ar6ViewFile(read(AR6_FIXTURE_PATH), read(AR6_PREREG_PATH), read(AR6_CALIBRATION_PATH), read(AR6_P1_PATH)));
console.log(`wrote ${AR6_VIEW_PATH}`);
