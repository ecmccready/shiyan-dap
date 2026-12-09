/**
 * AIR-1A (AIR-1 Amendment A: Adaptive Cost Intelligence): its new files, its edits of existing files and its guard edits.
 * The AIR-1A section renders on the existing /workbench/workspace route after AIR-1's section (added lines there).
 * Earlier checks import this list so the AIR-1A files do not count against their own milestone rules.
 */
export const AIR1A_PATHS: readonly string[] = [
  "src/lib/capability/engine/improvement-runtime/protocol-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/model-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/runtime-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/probes-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/evaluate-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/prereg-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/view-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/commits-air1a.ts",
  "src/components/capability/ImprovementRuntimeAmendmentA.tsx",
  "src/components/capability/improvement-runtime-v1a-data.ts",
  "scripts/improvement-runtime-v1a.ts",
  "scripts/improvement-runtime-v1a-view.ts",
  "scripts/improvement-runtime-v1a-paths.ts",
  "scripts/check-improvement-runtime-v1a.ts",
  "fixtures/capability/air-1a-prereg.json",
  "fixtures/capability/air-1a-p1.json",
  "fixtures/capability/air-1a-durable-p1.json",
  "fixtures/capability/air-1a.json",
  "fixtures/capability/air-1a-durable-final.json",
];

/** Existing files AIR-1A edits (additive only). */
export const AIR1A_EDITED_FILES: readonly string[] = [
  "package.json", // + improvement-runtime:v1a, improvement-runtime:v1a:view, check:improvement-runtime-v1a
  "src/app/workbench/workspace/page.tsx", // + import and render of the AIR-1A section (2 lines)
];

/**
 * Earlier check scripts edited with listed, additive guard lines only: an AIR-1A import plus one line removing the AIR-1A
 * files from their changed-file sets (next to the AIR-1 line), and/or one seed-scan allowlist line for the AIR-1A fixtures.
 * AIR-1's own check (scripts/check-improvement-runtime-v1.ts) is pinned byte-identical as AIR-1 history and is NOT edited.
 */
export const AIR1A_GUARD_EDITS: readonly string[] = [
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
