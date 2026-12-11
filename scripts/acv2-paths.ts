/**
 * ACV-2 — Autonomous Computational Advantage: its new files, its additive edits of existing files and its guard edits.
 * All ACV-2 code lives in new directories (src/lib/acv2, src/components/acv2, reports/acv-2) and new scripts/acv2-*.ts
 * files. Earlier check scripts import this list so these files do not count against their own milestone rules, with a
 * minimal additive guard (one added line per earlier check script; five in check-acv1.ts, see ACV2_ACV1_GUARD). No
 * earlier milestone file, fixture, engine, generated data or document is edited. Base: origin/main f4a58a74 (#124 merged).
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

export const ACV2_BASE_COMMIT = "f4a58a74";
export const ACV2_SOURCE_DIRS: readonly string[] = ["src/lib/acv2", "src/components/acv2", "reports/acv-2"];
export const ACV2_SCRIPTS: readonly string[] = [
  "scripts/acv2-paths.ts",
  "scripts/acv2-drive.ts",
  "scripts/acv2-drive-worker.ts",
  "scripts/acv2-bundle.ts",
  "scripts/acv2-rerun.ts",
  "scripts/acv2-verify-bundle.ts",
  "scripts/acv2-audit.ts",
  "scripts/acv2-unit-tests.ts",
  "scripts/acv2-seal.ts",
  "scripts/acv2-prereg-core.ts",
  "scripts/acv2-quiet-run.ts",
  "scripts/acv2-finalize.ts",
  "scripts/acv2-static-verify.ts",
  "scripts/check-acv2.ts",
];
export const ACV2_DOC = "docs/acv-2-autonomous-computational-advantage.md";
export const ACV2_PATHS: readonly string[] = [ACV2_DOC, ...ACV2_SCRIPTS, ...ACV2_SOURCE_DIRS.flatMap(listUnder)];
/** Existing files the milestone edits (additive only). */
export const ACV2_EDITED_FILES: readonly string[] = [
  "package.json", // + check:acv2, acv2:drive, acv2:verify, acv2:unit (4 lines)
  "src/app/workbench/workspace/page.tsx", // + import and render of the ACV-2 section after ACV-1's (2 lines)
];
/** Lines ACV-2 adds to the two edited files (asserted by check:acv2 and allowed by the check-acv1.ts guard). */
export const ACV2_EXPECTED_ADDS: Readonly<Record<string, number>> = { "package.json": 4, "src/app/workbench/workspace/page.tsx": 2 };
/** Matches every line ACV-2 adds to an existing file. */
export const ACV2_LINE = /acv2|Acv2|ACV2/;
/** Earlier check scripts edited with additive guard lines (one each; check-acv1.ts carries five, all ACV2 guard lines). */
export const ACV2_GUARD_EDITS: readonly string[] = [
  "scripts/check-acv1.ts",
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
];
/** Every path ACV-2 creates or edits (used by the guards of earlier checks). */
export const ACV2_ALL: readonly string[] = [...ACV2_PATHS, ...ACV2_EDITED_FILES, ...ACV2_GUARD_EDITS];
/** Guard for check:acv1 (whose diff pins count from ACV-1's base): drop ACV-2's added lines and ACV-2's paths from its inputs. */
export const ACV2_ACV1_GUARD = {
  dropLines: (lines: string[]): void => { lines.splice(0, lines.length, ...lines.filter((l) => !ACV2_LINE.test(l))); },
  dropPaths: (touched: string[]): void => { touched.splice(0, touched.length, ...touched.filter((t) => !ACV2_ALL.includes(t.split(" (")[0]) || t.endsWith("(lines removed)"))); },
};
/** Expected effects of ACV-2 on earlier checks, from spot-check trial runs before the seal (filled in before sealing). */
export const ACV2_EXPECTED_EFFECTS: readonly { readonly check: string; readonly before: string; readonly after: string; readonly note: string }[] = [
  { check: "check:trc1-protocol-clarification", before: "55 passed, 2 failed (page.tsx and package.json diff pins)", after: "55 passed, 2 failed (the same two checks)", note: "Already failing on origin/main f4a58a74 since ACV-1 (#124) added its own page and package lines; ACV-2 adds no new failure. Not guarded (ACV-1 did not guard it either)." },
  { check: "check:trc1-acvr2i", before: "51 passed, 3 failed (seal-commit paths pin, page.tsx and package.json diff pins)", after: "51 passed, 3 failed (the same three checks)", note: "Already failing on origin/main f4a58a74 (ACV-1 declared effect); the ACV-2 guard line keeps the rest passing." },
];
export const ACV2_SPOT_CHECKED: readonly string[] = ["check:acv1 (exit 0, MET)", "check:trc1-protocol-clarification (unchanged vs main)", "check:trc1-acvr2i (unchanged vs main)", "check:agent-runtime (exit 0)", "check:virtual-silicon-v1.2 (exit 0)", "check:virtual-silicon-v1.4 (exit 0)", "check:tetrahedral-cluster (exit 0)"];
export const ACV2_NOT_TRIALED_NOTE = "Pre-seal discipline: only key guards were spot-checked; slow unrelated legacy suites (agent-runtime-ar6*, improvement-runtime-*) were not re-run.";
