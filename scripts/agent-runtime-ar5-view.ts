/**
 * AR-5 page data: regenerate src/components/capability/agent-runtime-ar5-data.ts from the committed AR-5 fixture,
 * preregistration, and calibration artifact (no run). Run: npm run agent-runtime:ar5:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AR5_CALIBRATION_PATH, AR5_FIXTURE_PATH, AR5_PREREG_PATH } from "../src/lib/capability/engine/agent-runtime/demo-ar5";
import { AR5_VIEW_PATH, ar5ViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar5";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
writeFileSync(join(root, AR5_VIEW_PATH), ar5ViewFile(read(AR5_FIXTURE_PATH), read(AR5_PREREG_PATH), read(AR5_CALIBRATION_PATH)));
console.log("wrote", AR5_VIEW_PATH);
