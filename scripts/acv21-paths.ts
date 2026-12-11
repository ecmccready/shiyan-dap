/**
 * ACV-2.1 — Autonomous Computational Advantage: its new files, its additive edits of existing files and its guard edits.
 * All ACV-2.1 code lives in new directories (src/lib/acv21, src/components/acv21, reports/acv-2-1) and new scripts/acv21-*.ts
 * files. Earlier check scripts import this list so these files do not count against their own milestone rules, with a
 * minimal additive guard (one added line per earlier check script; five in check-acv1.ts, see ACV21_ACV1_GUARD). No
 * earlier milestone file, fixture, engine, generated data or document is edited. Base: origin/main 329d8c7f (#125 merged). Guard edits follow the ACV-2 pattern: one added line per earlier check script that carries an ACV-2 guard (check-acv1.ts carries five), plus five in check-acv2.ts.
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

export const ACV21_BASE_COMMIT = "329d8c7f";
export const ACV21_SOURCE_DIRS: readonly string[] = ["src/lib/acv21", "src/components/acv21", "reports/acv-2-1"];
export const ACV21_SCRIPTS: readonly string[] = [
  "scripts/acv21-paths.ts",
  "scripts/acv21-drive.ts",
  "scripts/acv21-drive-worker.ts",
  "scripts/acv21-bundle.ts",
  "scripts/acv21-rerun.ts",
  "scripts/acv21-verify-bundle.ts",
  "scripts/acv21-audit.ts",
  "scripts/acv21-unit-tests.ts",
  "scripts/acv21-seal.ts",
  "scripts/acv21-prereg-core.ts",
  "scripts/acv21-quiet-run.ts",
  "scripts/acv21-finalize.ts",
  "scripts/acv21-static-verify.ts",
  "scripts/check-acv21.ts",
];
export const ACV21_DOC = "docs/acv-2-1-adaptive-economic-convergence.md";
export const ACV21_PATHS: readonly string[] = [ACV21_DOC, ...ACV21_SCRIPTS, ...ACV21_SOURCE_DIRS.flatMap(listUnder)];
/** Existing files the milestone edits (additive only). */
export const ACV21_EDITED_FILES: readonly string[] = [
  "package.json", // + check:acv21, acv21:drive, acv21:verify, acv21:unit (4 lines)
  "src/app/workbench/workspace/page.tsx", // + import and render of the ACV-2.1 section after ACV-2's (2 lines)
];
/** Lines ACV-2.1 adds to the two edited files (asserted by check:acv21 and allowed by the check-acv1.ts guard). */
export const ACV21_EXPECTED_ADDS: Readonly<Record<string, number>> = { "package.json": 4, "src/app/workbench/workspace/page.tsx": 2 };
/** Matches every line ACV-2.1 adds to an existing file. */
export const ACV21_LINE = /acv21|Acv21|ACV21/;
/** Earlier check scripts edited with additive guard lines (one each; check-acv1.ts carries five, all ACV21 guard lines). */
export const ACV21_GUARD_EDITS: readonly string[] = [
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
  "scripts/check-acv2.ts",
];
/** Every path ACV-2.1 creates or edits (used by the guards of earlier checks). */
export const ACV21_ALL: readonly string[] = [...ACV21_PATHS, ...ACV21_EDITED_FILES, ...ACV21_GUARD_EDITS];
/** Guard for check:acv1 (whose diff pins count from ACV-1's base): drop ACV-2.1's added lines and ACV-2.1's paths from its inputs. */
export const ACV21_ACV1_GUARD = {
  dropLines: (lines: string[]): void => { lines.splice(0, lines.length, ...lines.filter((l) => !ACV21_LINE.test(l))); },
  dropPaths: (touched: string[]): void => { touched.splice(0, touched.length, ...touched.filter((t) => !ACV21_ALL.includes(t.split(" (")[0]) || t.endsWith("(lines removed)"))); },
};
/** Expected effects of ACV-2.1 on earlier checks, from spot-check trial runs before the seal (filled in before sealing). */
export const ACV21_EXPECTED_EFFECTS: readonly { readonly check: string; readonly before: string; readonly after: string; readonly note: string }[] = [
  { check: "check:trc1-protocol-clarification", before: "52 passed, 5 failed on origin/main 329d8c7f", after: "52 passed, 5 failed (identical check list)", note: "The historical issue disclosed by ACV-2 (#125: 55/2 → 52/5) is preserved as is; ACV-2.1 adds no new failure and does not rewrite it. It needs its own compatibility correction." },
  { check: "check:trc1-acvr2i", before: "51 passed, 3 failed on origin/main 329d8c7f", after: "50 passed, 4 failed", note: "New: 'guard edits are additive Amendment I lines only' fails because ACV-2.1 adds its one guard line to check-trc1-acvr2i.ts (the line keeps the diff-scope check passing). The other three failures are pre-existing." },
  { check: "check:acv2", before: "42/42 consistency, verdict NOT MET (exit 1)", after: "42/42 consistency, verdict NOT MET (exit 1)", note: "Unchanged with the five ACV21 guard lines; ACV-2's 23/24 NOT MET verdict reproduces." },
];
export const ACV21_SPOT_CHECKED: readonly string[] = ["check:acv2 (42/42 consistency, NOT MET as recorded)", "check:acv1 (exit 0, MET, 42/42)", "check:trc1-protocol-clarification (identical to main, 52/5)", "check:trc1-acvr2i (50/4; declared above)", "check:agent-runtime (exit 0, 33/0)", "check:virtual-silicon-v1.2 (exit 0)", "check:virtual-silicon-v1.4 (exit 0)", "check:tetrahedral-cluster (exit 0)"];
export const ACV21_NOT_TRIALED_NOTE = "Pre-seal discipline: only key guards were spot-checked; slow unrelated legacy suites (agent-runtime-ar6*, improvement-runtime-*) were not re-run.";
/** Guard for check:acv2 (whose diff pins count from ACV-2's base): add ACV-2.1's declared lines, drop ACV-2.1 lines and paths from its inputs. */
export const ACV21_ACV2_GUARD = {
  addExpected: (adds: Readonly<Record<string, number>>): void => { for (const [k, v] of Object.entries(ACV21_EXPECTED_ADDS)) (adds as Record<string, number>)[k] = (adds[k] ?? 0) + v; },
  dropLines: (lines: string[]): void => { lines.splice(0, lines.length, ...lines.filter((l) => !ACV21_LINE.test(l))); },
  dropPaths: (touched: string[]): void => { touched.splice(0, touched.length, ...touched.filter((t) => !ACV21_ALL.includes(t.split(" (")[0]) || t.endsWith("(lines removed)"))); },
};
