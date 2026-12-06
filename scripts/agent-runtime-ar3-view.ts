/**
 * AR-3 page data: regenerate src/components/capability/agent-runtime-ar3-data.ts from the committed AR-3 fixture and
 * preregistration (no run). Run: npm run agent-runtime:ar3:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AR3_FIXTURE_PATH, AR3_PREREG_PATH } from "../src/lib/capability/engine/agent-runtime/demo-ar3";
import { AR3_VIEW_PATH, ar3ViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar3";

const root = join(import.meta.dirname, "..");
writeFileSync(join(root, AR3_VIEW_PATH), ar3ViewFile(readFileSync(join(root, AR3_FIXTURE_PATH), "utf8"), readFileSync(join(root, AR3_PREREG_PATH), "utf8")));
console.log("wrote", AR3_VIEW_PATH);
