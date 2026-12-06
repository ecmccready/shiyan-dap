/**
 * AR-4 page data: regenerate src/components/capability/agent-runtime-ar4-data.ts from the committed AR-4 fixture and
 * preregistration (no run). Run: npm run agent-runtime:ar4:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AR4_FIXTURE_PATH, AR4_PREREG_PATH } from "../src/lib/capability/engine/agent-runtime/demo-ar4";
import { AR4_VIEW_PATH, ar4ViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar4";

const root = join(import.meta.dirname, "..");
writeFileSync(join(root, AR4_VIEW_PATH), ar4ViewFile(readFileSync(join(root, AR4_FIXTURE_PATH), "utf8"), readFileSync(join(root, AR4_PREREG_PATH), "utf8")));
console.log("wrote", AR4_VIEW_PATH);
