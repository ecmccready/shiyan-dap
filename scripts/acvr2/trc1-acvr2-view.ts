/** Regenerates src/components/capability/trc1-acvr2-data.ts from the committed fixtures (no measurement). Run: npm run trc1-acvr2:view */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ACVR2_PATHS } from "../../src/engine/acvr2/protocol-acvr2";
import { ACVR2_VIEW_PATH, acvr2ViewFile } from "./view-acvr2";

const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const src = process.argv.find((a) => a.startsWith("--from="))?.slice(7);
const fx = src ? readFileSync(join(src, "fixture.json"), "utf8") : read(ACVR2_PATHS.result);
const p1 = src ? readFileSync(join(src, "p1-raw.json"), "utf8") : read(ACVR2_PATHS.p1);
const pre = src ? JSON.stringify({ sealedAt: "smoke (not sealed)", smokeDisclosure: "smoke" }) : read(ACVR2_PATHS.prereg);
writeFileSync(join(root, ACVR2_VIEW_PATH), acvr2ViewFile(fx, p1, pre, read("fixtures/capability/trc1-acvr1.json")));
console.log(`wrote ${ACVR2_VIEW_PATH}${src ? ` (from ${src}; smoke preview, not evidence)` : ""}`);
