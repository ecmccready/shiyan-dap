/**
 * aethel.exec/1 — Aethel Node production execution contract (after ACV-2.8, base origin/main 355f0aba #135): its new files,
 * its one additive package.json edit, its one named route exception and its guard edits. Earlier check scripts import this
 * list so these files do not count against their own milestone rules (one added line each, the acv27-paths.ts convention).
 * Checked by check:aethel-exec.
 */
export const AETHEL_EXEC_BASE_COMMIT = "355f0aba";
/** The single named route exception for the route pins (AR1_ROUTE precedent). */
export const AETHEL_EXEC_ROUTE = "src/app/api/v1/exec/advise/route.ts";
export const AETHEL_EXEC_NEW_PREFIXES: readonly string[] = [
  "src/lib/aethel-exec/",
  "scripts/check-aethel-exec.ts",
  "scripts/aethel-exec-paths.ts",
  "docs/aethel-exec-contract.md",
  "reports/aethel-exec/",
];
export const AETHEL_EXEC_PATHS: readonly string[] = [
  "src/lib/aethel-exec/advise.ts",
  "src/lib/aethel-exec/evidence-ref.ts",
  "src/lib/aethel-exec/exec-contract.ts",
  "src/lib/aethel-exec/frame-selector.ts",
  "src/lib/aethel-exec/index.ts",
  "src/lib/aethel-exec/substrate-view.ts",
  "scripts/check-aethel-exec.ts",
  "scripts/aethel-exec-paths.ts",
  "docs/aethel-exec-contract.md",
  "reports/aethel-exec/check-aethel-exec.json",
  "reports/aethel-exec/gate-runs.json",
  AETHEL_EXEC_ROUTE,
];
export const AETHEL_EXEC_EDITED_FILES: readonly string[] = ["package.json"];
/** Earlier check scripts that gained one AETHEL_EXEC guard line (filled in from the before/after check runs). */
export const AETHEL_EXEC_GUARD_EDITS: readonly string[] = ["scripts/check-acv1.ts", "scripts/check-virtual-silicon-v1.2.ts"];
/** Lines aethel.exec/1 adds to files that earlier checks pin by line (package.json script and guard lines). */
export const AETHEL_EXEC_LINE = /AETHEL_EXEC|aethel-exec/;
/** Declared added lines per edited file, for checks that count additions from their own base. */
export const AETHEL_EXEC_EXPECTED_ADDS: Readonly<Record<string, number>> = { "package.json": 1 };
/** Guard for check:acv1: drop aethel.exec/1 lines from its line-pinned inputs (they are checked by check:aethel-exec). */
export const AETHEL_EXEC_ACV1_GUARD = {
  dropLines: (lines: string[]): void => { lines.splice(0, lines.length, ...lines.filter((l) => !AETHEL_EXEC_LINE.test(l))); },
};
export const AETHEL_EXEC_ALL: readonly string[] = [...AETHEL_EXEC_PATHS, ...AETHEL_EXEC_EDITED_FILES, ...AETHEL_EXEC_GUARD_EDITS];
