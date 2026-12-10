/**
 * AIR-2 (Cross-Environment Transfer of Verified Optimization): its new files, its edits of existing files and its guard
 * edits. The AIR-2 section renders on the existing /workbench/workspace route after AIR-1A's section (added lines there).
 * Earlier checks import this list so the AIR-2 files do not count against their own milestone rules.
 */
export const AIR2_PATHS: readonly string[] = [
  "src/lib/capability/engine/improvement-runtime/protocol-air2.ts",
  "src/lib/capability/engine/improvement-runtime/backend-air2.ts",
  "src/lib/capability/engine/improvement-runtime/transfer-air2.ts",
  "src/lib/capability/engine/improvement-runtime/runtime-air2.ts",
  "src/lib/capability/engine/improvement-runtime/probes-air2.ts",
  "src/lib/capability/engine/improvement-runtime/evaluate-air2.ts",
  "src/lib/capability/engine/improvement-runtime/prereg-air2.ts",
  "src/lib/capability/engine/improvement-runtime/view-air2.ts",
  "src/lib/capability/engine/improvement-runtime/commits-air2.ts",
  "src/components/capability/CrossEnvironmentTransfer.tsx",
  "src/components/capability/improvement-runtime-air2-data.ts",
  "scripts/improvement-runtime-air2.ts",
  "scripts/improvement-runtime-air2-view.ts",
  "scripts/improvement-runtime-air2-paths.ts",
  "scripts/check-improvement-runtime-air2.ts",
  "fixtures/capability/air-2-prereg.json",
  "fixtures/capability/air-2-p1.json",
  "fixtures/capability/air-2-durable-p1.json",
  "fixtures/capability/air-2.json",
  "fixtures/capability/air-2-durable-final.json",
];

/** Existing files AIR-2 edits (additive only). */
export const AIR2_EDITED_FILES: readonly string[] = [
  "package.json", // + improvement-runtime:air2, improvement-runtime:air2:view, check:improvement-runtime-air2
  "src/app/workbench/workspace/page.tsx", // + import and render of the AIR-2 section (2 lines)
];

/**
 * Earlier check scripts edited with listed, additive guard lines only: an AIR-2 import plus one line removing the AIR-2
 * files from their changed-file sets (next to the AIR-1A line), and/or one seed-scan allowlist line for the AIR-2 fixtures.
 * AIR-1's and AIR-1A's own checks are pinned byte-identical as history (sealed in the AIR-2 preregistration) and are NOT edited.
 */
export const AIR2_GUARD_EDITS: readonly string[] = [
  "scripts/check-agent-runtime.ts",
  "scripts/check-virtual-silicon-v0.ts",
  "scripts/check-virtual-silicon-v0.1.ts",
  "scripts/check-virtual-silicon-v0.2.ts",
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
];
