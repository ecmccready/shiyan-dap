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
export const AETHEL_EXEC_GUARD_EDITS: readonly string[] = [
  "scripts/check-acv1.ts",
  "scripts/check-acv2.ts",
  "scripts/check-acv21.ts",
  "scripts/check-acv22.ts",
  "scripts/check-acv23.ts",
  "scripts/check-acv24.ts",
  "scripts/check-acv25.ts",
  "scripts/check-acv26.ts",
  "scripts/check-acv27.ts",
  "scripts/check-agent-runtime.ts",
  "scripts/check-trc1-protocol-clarification.ts",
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
  "scripts/trc1d-post/check-trc1-acvr2d.ts",
  "scripts/trc1e-post/check-trc1-acvr2e.ts",
  "scripts/trc1f-post/check-trc1-acvr2f.ts",
  "scripts/trc1g-post/check-trc1-acvr2g.ts",
  "scripts/trc1h-post/check-trc1-acvr2h.ts",
  "scripts/trc1i-post/check-trc1-acvr2i.ts",
  "scripts/validation/check-trc1-acvr2.ts",
  "scripts/validation/check-trc1-acvr2b.ts",
  "scripts/validation/check-trc1-acvr2c.ts",
];
/** Lines aethel.exec/1 adds to files that earlier checks pin by line (package.json script and guard lines). */
export const AETHEL_EXEC_LINE = /AETHEL_EXEC|aethel-exec/;
/** Declared added lines per edited file, for checks that count additions from their own base. */
export const AETHEL_EXEC_EXPECTED_ADDS: Readonly<Record<string, number>> = { "package.json": 1 };
/** Guard for check:acv1: drop aethel.exec/1 lines from its line-pinned inputs (they are checked by check:aethel-exec). */
/** Earlier check scripts whose one route-diff line gained the named exception (the only rewritten lines; verified by G1). */
export const AETHEL_EXEC_ROUTE_EXCEPTION_FILES: readonly string[] = ["scripts/check-virtual-silicon-v1.1a.ts", "scripts/check-virtual-silicon-v1.2.ts"];
/** Guard for check:acv1 and check:acv2..acv27 (line- and path-pinned from their own bases): drop aethel.exec/1 lines and paths. */
export const AETHEL_EXEC_ACV_GUARD = {
  addExpected: (adds: Readonly<Record<string, number>>): void => { for (const [k, v] of Object.entries(AETHEL_EXEC_EXPECTED_ADDS)) (adds as Record<string, number>)[k] = (adds[k] ?? 0) + v; },
  /** Drops added AETHEL_EXEC lines, and a removed line only when an added line equals it plus the named route exception. */
  dropLines: (lines: string[]): void => {
    const exc = " || line.endsWith(AETHEL_EXEC_ROUTE)";
    const rewritten = lines.filter((l) => l.startsWith("+") && l.includes(exc)).map((l) => "-" + l.slice(1).replace(exc, ""));
    lines.splice(0, lines.length, ...lines.filter((l) => !(l.startsWith("+") && AETHEL_EXEC_LINE.test(l)) && !rewritten.includes(l)));
  },
  dropPaths: (touched: string[]): void => {
    touched.splice(0, touched.length, ...touched.filter((t) => {
      const p = t.split(" (")[0];
      if (!AETHEL_EXEC_ALL.includes(p)) return true;
      return t.endsWith("(lines removed)") && !AETHEL_EXEC_ROUTE_EXCEPTION_FILES.includes(p);
    }));
  },
};
/** Count of removed lines in a -U0 diff that are not the named route-exception rewrite of an AR1_ROUTE line. */
export function aethelExecUnexplainedRemovals(diff: string): number {
  const lines = diff.split("\n");
  const added = lines.filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1));
  return lines.filter((l) => l.startsWith("-") && !l.startsWith("---"))
    .filter((l) => !added.includes(l.slice(1).replace("line.endsWith(AR1_ROUTE))", "line.endsWith(AR1_ROUTE) || line.endsWith(AETHEL_EXEC_ROUTE))"))).length;
}
export const AETHEL_EXEC_ACV1_GUARD = AETHEL_EXEC_ACV_GUARD;
export const AETHEL_EXEC_ALL: readonly string[] = [...AETHEL_EXEC_PATHS, ...AETHEL_EXEC_EDITED_FILES, ...AETHEL_EXEC_GUARD_EDITS];
