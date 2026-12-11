/**
 * ACV-2.6 — Paired-Incumbent Dispatch & Ultra-Low-Overhead LEAVE_ALONE: its new files, its additive edits of existing files and its guard edits.
 * All ACV-2.6 code lives in new directories (src/lib/acv26, src/components/acv26, reports/acv-2-6) and new scripts/acv26-*.ts
 * files. Earlier check scripts import this list so these files do not count against their own milestone rules, with a
 * minimal additive guard (one added line per earlier check script; five in check-acv1.ts, check-acv2.ts, check-acv21.ts,
 * check-acv22.ts, check-acv23.ts, check-acv24.ts and check-acv25.ts). No earlier milestone file, fixture, engine, generated data or document is edited.
 * Base: origin/main 16eb92c4 (#130 merged).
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

export const ACV26_BASE_COMMIT = "16eb92c4";
export const ACV26_SOURCE_DIRS: readonly string[] = ["src/lib/acv26", "src/components/acv26", "reports/acv-2-6"];
export const ACV26_SCRIPTS: readonly string[] = [
  "scripts/acv26-paths.ts",
  "scripts/acv26-drive.ts",
  "scripts/acv26-drive-worker.ts",
  "scripts/acv26-bundle.ts",
  "scripts/acv26-rerun.ts",
  "scripts/acv26-verify-bundle.ts",
  "scripts/acv26-audit.ts",
  "scripts/acv26-unit-tests.ts",
  "scripts/acv26-seal.ts",
  "scripts/acv26-prereg-core.ts",
  "scripts/acv26-quiet-run.ts",
  "scripts/acv26-finalize.ts",
  "scripts/acv26-static-verify.ts",
  "scripts/check-acv26.ts",
];
export const ACV26_DOC = "docs/acv-2-6-paired-low-overhead-convergence.md";
export const ACV26_PATHS: readonly string[] = [ACV26_DOC, ...ACV26_SCRIPTS, ...ACV26_SOURCE_DIRS.flatMap(listUnder)];
/** Existing files the milestone edits (additive only). */
export const ACV26_EDITED_FILES: readonly string[] = [
  "package.json", // + check:acv26, acv26:drive, acv26:verify, acv26:unit (4 lines)
  "src/app/workbench/workspace/page.tsx", // + import and render of the ACV-2.6 section after ACV-2.5's (2 lines)
];
/** Lines ACV-2.6 adds to the two edited files (asserted by check:acv26 and allowed by the check-acv1.ts guard). */
export const ACV26_EXPECTED_ADDS: Readonly<Record<string, number>> = { "package.json": 4, "src/app/workbench/workspace/page.tsx": 2 };
/** Matches every line ACV-2.6 adds to an existing file. */
export const ACV26_LINE = /acv26|Acv26|ACV26/;
/** Earlier check scripts edited with additive guard lines (one each; check-acv1.ts, check-acv2.ts, check-acv21.ts, check-acv22.ts, check-acv23.ts, check-acv24.ts and check-acv25.ts carry five, all ACV26 guard lines). */
export const ACV26_GUARD_EDITS: readonly string[] = [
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
  "scripts/check-acv21.ts",
  "scripts/check-acv22.ts",
  "scripts/check-acv23.ts",
  "scripts/check-acv24.ts",
  "scripts/check-acv25.ts",
];
/** Every path ACV-2.6 creates or edits (used by the guards of earlier checks). */
export const ACV26_ALL: readonly string[] = [...ACV26_PATHS, ...ACV26_EDITED_FILES, ...ACV26_GUARD_EDITS];
/** Guard for check:acv1 (whose diff pins count from ACV-1's base): drop ACV-2.6's added lines and ACV-2.6's paths from its inputs. */
export const ACV26_ACV1_GUARD = {
  dropLines: (lines: string[]): void => { lines.splice(0, lines.length, ...lines.filter((l) => !ACV26_LINE.test(l))); },
  dropPaths: (touched: string[]): void => { touched.splice(0, touched.length, ...touched.filter((t) => !ACV26_ALL.includes(t.split(" (")[0]) || t.endsWith("(lines removed)"))); },
};
/** Expected effects of ACV-2.6 on earlier checks, from spot-check trial runs on a committed tree before the seal. */
export const ACV26_EXPECTED_EFFECTS: readonly { readonly check: string; readonly before: string; readonly after: string; readonly note: string }[] = [
  { check: "check:trc1-protocol-clarification", before: "52 passed, 5 failed on origin/main 16eb92c4", after: "52 passed, 5 failed (identical check list)", note: "The historical issue disclosed by ACV-2 (#125: 55/2 → 52/5) is preserved as is; ACV-2.6 adds no new failure and does not rewrite it." },
  { check: "check:trc1-acvr2i", before: "50 passed, 4 failed on origin/main 16eb92c4", after: "50 passed, 4 failed (identical check list)", note: "ACV-2.6's guard line falls under the already-failing 'guard edits are additive Amendment I lines only' check; no new failure." },
  { check: "check:acv25", before: "46/47 consistency, verdict NOT MET (exit 1)", after: "46/47 consistency, verdict NOT MET (exit 1)", note: "Unchanged with the five ACV26 guard lines; ACV-2.5's recorded prereg-placeholder slip stays as disclosed; its 23/24 NOT MET verdict reproduces." },
  { check: "check:acv24", before: "46/46 consistency, verdict NOT MET (exit 1)", after: "46/46 consistency, verdict NOT MET (exit 1)", note: "Unchanged with the five ACV26 guard lines; ACV-2.4's 23/24 NOT MET verdict reproduces." },
  { check: "check:acv23", before: "45/45 consistency, verdict NOT MET (exit 1)", after: "45/45 consistency, verdict NOT MET (exit 1)", note: "Unchanged with the five ACV26 guard lines; ACV-2.3's 22/24 NOT MET verdict reproduces." },
  { check: "check:acv22", before: "44/44 consistency, verdict NOT MET (exit 1)", after: "44/44 consistency, verdict NOT MET (exit 1)", note: "Unchanged with the five ACV26 guard lines; ACV-2.2's 23/24 NOT MET verdict reproduces." },
  { check: "check:acv21", before: "43/43 consistency, verdict NOT MET (exit 1)", after: "43/43 consistency, verdict NOT MET (exit 1)", note: "Unchanged with the five ACV26 guard lines; ACV-2.1's 23/24 NOT MET verdict reproduces." },
  { check: "check:acv2", before: "42/42 consistency, verdict NOT MET (exit 1)", after: "42/42 consistency, verdict NOT MET (exit 1)", note: "Unchanged with the five ACV26 guard lines; ACV-2's 23/24 NOT MET verdict reproduces." },
];
export const ACV26_SPOT_CHECKED: readonly string[] = ["check:acv25 (46/47 consistency as on main, NOT MET as recorded)", "check:acv24 (46/46 consistency, NOT MET as recorded)", "check:acv23 (45/45 consistency, NOT MET as recorded)", "check:acv22 (44/44 consistency, NOT MET as recorded)", "check:acv21 (43/43 consistency, NOT MET as recorded)", "check:acv2 (42/42 consistency, NOT MET as recorded)", "check:acv1 (exit 0, MET, 42/42)", "check:trc1-protocol-clarification (identical to main, 52/5)", "check:trc1-acvr2i (identical to main, 50/4)", "check:agent-runtime (exit 0, 33/33)", "check:virtual-silicon-v1.2 (exit 0)", "check:virtual-silicon-v1.4 (exit 0)", "check:tetrahedral-cluster (exit 0)"];
export const ACV26_NOT_TRIALED_NOTE = "Pre-seal discipline: the thirteen listed checks were spot-checked on the committed pre-seal tree 24482042 (results identical to origin/main 16eb92c4); slow unrelated legacy suites (agent-runtime-ar6*, improvement-runtime-*) were not re-run.";
/** Guard for check:acv2 (whose diff pins count from ACV-2's base): add ACV-2.6's declared lines, drop ACV-2.6 lines and paths from its inputs. */
export const ACV26_ACV2_GUARD = {
  addExpected: (adds: Readonly<Record<string, number>>): void => { for (const [k, v] of Object.entries(ACV26_EXPECTED_ADDS)) (adds as Record<string, number>)[k] = (adds[k] ?? 0) + v; },
  dropLines: (lines: string[]): void => { lines.splice(0, lines.length, ...lines.filter((l) => !ACV26_LINE.test(l))); },
  dropPaths: (touched: string[]): void => { touched.splice(0, touched.length, ...touched.filter((t) => !ACV26_ALL.includes(t.split(" (")[0]) || t.endsWith("(lines removed)"))); },
};
/** Guard for check:acv21 (whose diff pins count from ACV-2.1's base): add ACV-2.6's declared lines, drop ACV-2.6 lines and paths from its inputs. */
export const ACV26_ACV21_GUARD = ACV26_ACV2_GUARD;
/** Guard for check:acv22 (whose diff pins count from ACV-2.2's base): add ACV-2.6's declared lines, drop ACV-2.6 lines and paths from its inputs. */
export const ACV26_ACV22_GUARD = ACV26_ACV2_GUARD;
/** Guard for check:acv23 (whose diff pins count from ACV-2.3's base): add ACV-2.6's declared lines, drop ACV-2.6 lines and paths from its inputs. */
export const ACV26_ACV23_GUARD = ACV26_ACV2_GUARD;
/** Guard for check:acv24 (whose diff pins count from ACV-2.4's base): add ACV-2.6's declared lines, drop ACV-2.6 lines and paths from its inputs. */
export const ACV26_ACV24_GUARD = ACV26_ACV2_GUARD;
/** Guard for check:acv25 (whose diff pins count from ACV-2.5's base): add ACV-2.6's declared lines, drop ACV-2.6 lines and paths from its inputs. */
export const ACV26_ACV25_GUARD = ACV26_ACV2_GUARD;
