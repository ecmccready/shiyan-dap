/**
 * AR-5a page data: regenerate src/components/capability/agent-runtime-ar5a-data.ts from the committed AR-5a fixture,
 * preregistration, and calibration artifact (no run). Run: npm run agent-runtime:ar5a:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AR5A_CALIBRATION_PATH, AR5A_FIXTURE_PATH, AR5A_PREREG_PATH } from "../src/lib/capability/engine/agent-runtime/demo-ar5a";
import { AR5A_VIEW_PATH, ar5aViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar5a";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
writeFileSync(join(root, AR5A_VIEW_PATH), ar5aViewFile(read(AR5A_FIXTURE_PATH), read(AR5A_PREREG_PATH), read(AR5A_CALIBRATION_PATH)));
console.log("wrote", AR5A_VIEW_PATH);
