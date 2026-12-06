/**
 * AR-3a page data: regenerate src/components/capability/agent-runtime-ar3a-data.ts from the committed AR-3a fixture and
 * preregistration (no run). Run: npm run agent-runtime:ar3a:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AR3A_FIXTURE_PATH, AR3A_PREREG_PATH } from "../src/lib/capability/engine/agent-runtime/demo-ar3a";
import { AR3A_VIEW_PATH, ar3aViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar3a";

const root = join(import.meta.dirname, "..");
writeFileSync(join(root, AR3A_VIEW_PATH), ar3aViewFile(readFileSync(join(root, AR3A_FIXTURE_PATH), "utf8"), readFileSync(join(root, AR3A_PREREG_PATH), "utf8")));
console.log("wrote", AR3A_VIEW_PATH);
