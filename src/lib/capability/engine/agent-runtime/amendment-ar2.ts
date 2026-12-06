/**
 * AR-2 post-run amendments to sealed files. Each one was found after the pre-registered run, is reported on the page and
 * in the PR, and must leave the emitted JavaScript of the file identical (checked by transpiling the sealed and the
 * amended text), so it cannot change any result. The committed fixture is reproduced byte for byte by replaying the
 * exact sealed tree from the seal commit (npm run agent-runtime:ar2 and npm run check:agent-runtime-ar2 both do this).
 */
export const AR2_SEAL_COMMIT = "9e33615a63f4d6a4f867c73b6d49bb79a1b3e7ea";
export const AR2_RUN_COMMIT = "2515246bc58c1658b81f4130c1bcd6cbe591b8dc";

export type AmendmentAR2 = { readonly id: string; readonly file: string; readonly before: string; readonly after: string; readonly found: string; readonly reason: string };

export const AMENDMENTS_AR2: readonly AmendmentAR2[] = [
  {
    id: "A1",
    file: "src/lib/capability/engine/agent-runtime/demo-ar2.ts",
    before: '  if (SMOKE_DISCLOSURE_AR2 === "TBD") throw new Error("the smoke-test disclosure must be written before sealing");',
    after: '  if ((SMOKE_DISCLOSURE_AR2 as string) === "TBD") throw new Error("the smoke-test disclosure must be written before sealing");',
    found: "after the run, by npx tsc --noEmit (TS2367: the guard compares the now-written disclosure literal with \"TBD\"); the last pre-seal tsc run still had the \"TBD\" placeholder",
    reason: "type-only: a string cast so the compiler accepts the guard; the emitted JavaScript is identical, so no behaviour or result can change",
  },
];
