/**
 * Regenerates src/components/capability/agent-runtime-ar61a-data.ts from the AR-6.1a fixtures (no measurement): the final
 * fixture, the Addendum 1 redo P0 / P1 artifacts, the sealed addendum and the sealed original preregistration.
 * Run: npm run agent-runtime:ar6.1a:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AR61A_PREREG_PATH } from "../src/lib/capability/engine/agent-runtime/demo-ar61a";
import { AR61A_R1_ADDENDUM_PATH, AR61A_R1_CALIBRATION_PATH, AR61A_R1_FIXTURE_PATH, AR61A_R1_P1_PATH } from "../src/lib/capability/engine/agent-runtime/addendum-ar61a-r1";
import { AR61A_VIEW_PATH, ar61aViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar61a";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
writeFileSync(join(root, AR61A_VIEW_PATH), ar61aViewFile(read(AR61A_R1_FIXTURE_PATH), read(AR61A_PREREG_PATH), read(AR61A_R1_CALIBRATION_PATH), read(AR61A_R1_P1_PATH), read(AR61A_R1_ADDENDUM_PATH)));
console.log(`wrote ${AR61A_VIEW_PATH}`);
