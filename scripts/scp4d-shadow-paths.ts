/**
 * aethel.scp-shadow/1 — 4D-SCP software-model shadow wiring (after aethel.exec/1, base origin/main d9134bae #136): its new files, its one
 * additive page mount and its guard edits. Earlier check scripts import this list so these files do not count against their own
 * milestone rules (one added line each, the aethel-exec-paths.ts convention). Checked by scripts/check-scp4d-shadow-wiring.ts.
 */
import { SCP4D_STUB_ALL } from "./scp4d-stub-paths"; // SCP4D_STUB: declared aethel.scp-stub/1 paths
export const SCP4D_SHADOW_BASE_COMMIT = "d9134bae";
export const SCP4D_SHADOW_PAGE = "src/app/workbench/virtual-silicon/page.tsx";
export const SCP4D_SHADOW_NEW_PATHS: readonly string[] = [
  "src/lib/aethel-scp-shadow/index.ts",
  "src/components/virtual-silicon/ScpShadowAdvisoryPanel.tsx",
  "docs/scp4d-shadow-wiring-contract.md",
  "scripts/check-scp4d-shadow-wiring.ts",
  "scripts/scp4d-shadow-paths.ts",
  ...SCP4D_STUB_ALL, // SCP4D_STUB: aethel.scp-stub/1 declared paths (scripts/scp4d-stub-paths.ts)
];
/** The one existing file edited: one import line and one element (plus one blank line) on the Virtual Silicon page. */
export const SCP4D_SHADOW_EDITED_FILES: readonly string[] = [SCP4D_SHADOW_PAGE];
/** Earlier check scripts that gained SCP4D_SHADOW guard lines only (filled in from the before/after check runs). */
export const SCP4D_SHADOW_GUARD_EDITS: readonly string[] = [
  "scripts/check-acv1.ts",
  "scripts/check-acv2.ts",
  "scripts/check-acv21.ts",
  "scripts/check-acv22.ts",
  "scripts/check-acv23.ts",
  "scripts/check-acv24.ts",
  "scripts/check-acv25.ts",
  "scripts/check-acv26.ts",
  "scripts/check-acv27.ts",
  "scripts/check-aethel-exec.ts",
  "scripts/check-agent-runtime.ts",
  "scripts/check-trc1-protocol-clarification.ts",
  "scripts/check-virtual-silicon-v0.1.ts",
  "scripts/check-virtual-silicon-v0.2.ts",
  "scripts/check-virtual-silicon-v0.4.ts",
  "scripts/check-virtual-silicon-v0.5.ts",
  "scripts/check-virtual-silicon-v0.6.ts",
  "scripts/check-virtual-silicon-v0.7.ts",
  "scripts/check-virtual-silicon-v0.8.ts",
  "scripts/check-virtual-silicon-v0.9.ts",
  "scripts/check-virtual-silicon-v0.ts",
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
