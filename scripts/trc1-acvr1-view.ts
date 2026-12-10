/**
 * Regenerates src/components/capability/trc1-acvr1-data.ts from the committed TRC-1 + ACVR-1 fixture (no measurement).
 * Run: npm run trc1-acvr1:view
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TRC1_FIXTURE_PATH } from "../src/lib/capability/engine/trc1/protocol-trc1";
import { TRC1_VIEW_PATH, trc1ViewFile } from "../src/lib/capability/engine/trc1/view-trc1";

const root = join(import.meta.dirname, "..");
writeFileSync(join(root, TRC1_VIEW_PATH), trc1ViewFile(readFileSync(join(root, TRC1_FIXTURE_PATH), "utf8")));
console.log(`wrote ${TRC1_VIEW_PATH}`);
