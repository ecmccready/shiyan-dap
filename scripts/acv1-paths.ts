/**
 * Aethel Node v1.0 / ACV-1: its new files, its additive edits of existing files and its guard edits. All v1.0 code lives
 * in new directories (src/lib/aethel-v1, src/components/aethel-v1, src/app/api/aethel-v1, reports/acv-1) and new
 * scripts/acv1-*.ts files. Earlier check scripts import this list so these files do not count against their own
 * milestone rules, with the same minimal additive guard pattern as the TRC-1 Protocol Clarification (an import plus one
 * line removing or allowing these paths). No earlier milestone file, fixture, engine, generated data or document is
 * edited. Base: origin/main 6a9b1935 (#123 merged).
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
function listUnder(rel: string): string[] {
  const abs = join(root, rel);
  if (!existsSync(abs)) return [];
  const out: string[] = [];
  const walk = (d: string, r: string) => { for (const n of readdirSync(d).sort()) { const p = join(d, n), q = `${r}/${n}`; if (statSync(p).isDirectory()) walk(p, q); else out.push(q); } };
  walk(abs, rel);
  return out;
}

export const ACV1_BASE_COMMIT = "6a9b1935";
export const ACV1_SOURCE_DIRS: readonly string[] = ["src/lib/aethel-v1", "src/components/aethel-v1", "src/app/api/aethel-v1", "reports/acv-1"];
export const ACV1_SCRIPTS: readonly string[] = [
  "scripts/acv1-paths.ts",
  "scripts/acv1-drive.ts",
  "scripts/acv1-drive-worker.ts",
  "scripts/acv1-verify-bundle.ts",
  "scripts/acv1-audit.ts",
  "scripts/acv1-unit-tests.ts",
  "scripts/acv1-seal.ts",
  "scripts/acv1-prereg-core.ts",
  "scripts/acv1-quiet-run.ts",
  "scripts/acv1-finalize.ts",
  "scripts/acv1-static-verify.ts",
  "scripts/check-acv1.ts",
];
export const ACV1_DOC = "docs/aethel-node-v1-acv1.md";
/** Every new file of the milestone (the source directories are listed from disk). */
export const ACV1_PATHS: readonly string[] = [ACV1_DOC, ...ACV1_SCRIPTS, ...ACV1_SOURCE_DIRS.flatMap(listUnder)];
/** Existing files the milestone edits (additive only). */
export const ACV1_EDITED_FILES: readonly string[] = [
  "package.json", // + check:acv1, acv1:drive, acv1:verify, acv1:unit (4 lines)
  "src/app/workbench/workspace/page.tsx", // + import and render of the Aethel Node v1.0 / ACV-1 section after the Protocol Clarification's (2 lines)
];
/** Earlier check scripts edited with listed, additive guard lines only (an import and one allow or delete line each). */
export const ACV1_GUARD_EDITS: readonly string[] = [
  "scripts/check-agent-runtime.ts",
  "scripts/check-virtual-silicon-v0.4.ts",
  "scripts/check-virtual-silicon-v0.5.ts",
  "scripts/check-virtual-silicon-v0.6.ts",
  "scripts/check-virtual-silicon-v0.7.ts",
  "scripts/check-virtual-silicon-v0.8.ts",
  "scripts/check-virtual-silicon-v0.9.ts",
  "scripts/check-virtual-silicon-v1.0.ts",
  "scripts/check-virtual-silicon-v1.1.ts",
  "scripts/check-virtual-silicon-v1.1a.ts",
  "scripts/check-virtual-silicon-v1.2.ts",
  "scripts/check-virtual-silicon-v1.2a.ts",
  "scripts/check-virtual-silicon-v1.3.ts",
  "scripts/check-virtual-silicon-v1.3a.ts",
  "scripts/check-virtual-silicon-v1.4.ts",
  "scripts/validation/check-trc1-acvr2.ts",
  "scripts/validation/check-trc1-acvr2b.ts",
  "scripts/validation/check-trc1-acvr2c.ts",
  "scripts/trc1d-post/check-trc1-acvr2d.ts",
  "scripts/trc1e-post/check-trc1-acvr2e.ts",
  "scripts/trc1f-post/check-trc1-acvr2f.ts",
  "scripts/trc1g-post/check-trc1-acvr2g.ts",
  "scripts/trc1h-post/check-trc1-acvr2h.ts",
  "scripts/trc1i-post/check-trc1-acvr2i.ts",
  "scripts/check-trc1-protocol-clarification.ts",
];
/**
 * EVERY expected effect of the milestone on earlier checks, from trial runs of each earlier check on origin/main (6a9b1935)
 * and on this branch before the seal. Filled in from the trial before the seal commit.
 */
export const ACV1_EXPECTED_EFFECTS: readonly { readonly check: string; readonly before: string; readonly after: string; readonly newlyFailing: readonly string[] }[] = [];
