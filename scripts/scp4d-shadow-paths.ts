/**
 * aethel.scp-shadow/1 — 4D-SCP software-model shadow wiring (after aethel.exec/1, base origin/main d9134bae #136): its new files, its one
 * additive page mount and its guard edits. Earlier check scripts import this list so these files do not count against their own
 * milestone rules (one added line each, the aethel-exec-paths.ts convention). Checked by scripts/check-scp4d-shadow-wiring.ts.
 */
export const SCP4D_SHADOW_BASE_COMMIT = "d9134bae";
export const SCP4D_SHADOW_PAGE = "src/app/workbench/virtual-silicon/page.tsx";
export const SCP4D_SHADOW_NEW_PATHS: readonly string[] = [
  "src/lib/aethel-scp-shadow/index.ts",
  "src/components/virtual-silicon/ScpShadowAdvisoryPanel.tsx",
  "docs/scp4d-shadow-wiring-contract.md",
  "scripts/check-scp4d-shadow-wiring.ts",
  "scripts/scp4d-shadow-paths.ts",
];
/** The one existing file edited: one import line and one element (plus one blank line) on the Virtual Silicon page. */
export const SCP4D_SHADOW_EDITED_FILES: readonly string[] = [SCP4D_SHADOW_PAGE];
/** Earlier check scripts that gained SCP4D_SHADOW guard lines only (filled in from the before/after check runs). */
export const SCP4D_SHADOW_GUARD_EDITS: readonly string[] = [];
/** Lines the shadow wiring adds to files that earlier checks pin by line (page mount and guard lines). */
export const SCP4D_SHADOW_LINE = /SCP4D_SHADOW|scp4d-shadow|ScpShadowAdvisoryPanel/;
export const SCP4D_SHADOW_ALL: readonly string[] = [...SCP4D_SHADOW_NEW_PATHS, ...SCP4D_SHADOW_EDITED_FILES, ...SCP4D_SHADOW_GUARD_EDITS];
/** True for a path declared by the shadow wiring (new file, the page mount, or a guard edit). */
export function isScp4dShadowPath(p: string): boolean {
  return SCP4D_SHADOW_ALL.includes(p.split(" (")[0]);
}
/** Guard helpers for earlier checks: drop declared shadow paths, and added shadow lines (the page mount and guard lines; blank adds in the page). */
export const SCP4D_SHADOW_GUARD = {
  dropPaths: (touched: string[]): void => {
    touched.splice(0, touched.length, ...touched.filter((t) => !isScp4dShadowPath(t)));
  },
  dropLines: (lines: string[]): void => {
    lines.splice(0, lines.length, ...lines.filter((l) => !(l.startsWith("+") && SCP4D_SHADOW_LINE.test(l))));
  },
};
