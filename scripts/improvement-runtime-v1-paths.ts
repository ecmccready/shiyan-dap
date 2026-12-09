/**
 * AIR-1 (Aethel Node Autonomous Improvement Runtime v1): its new files, its edits of existing files and its guard edits.
 * The control plane renders as a new section on the existing /workbench/workspace route (two added lines there).
 * Earlier checks import this list so the AIR-1 files do not count against their own milestone rules.
 */
export const AIR1_PATHS: readonly string[] = [
  "src/lib/capability/engine/improvement-runtime/contract-air1.ts",
  "src/lib/capability/engine/improvement-runtime/modules-air1.ts",
  "src/lib/capability/engine/improvement-runtime/durable-air1.ts",
  "src/lib/capability/engine/improvement-runtime/compute-adapter-air1.ts",
  "src/lib/capability/engine/improvement-runtime/protocol-air1.ts",
  "src/lib/capability/engine/improvement-runtime/runtime-air1.ts",
  "src/lib/capability/engine/improvement-runtime/probes-air1.ts",
  "src/lib/capability/engine/improvement-runtime/evaluate-air1.ts",
  "src/lib/capability/engine/improvement-runtime/prereg-air1.ts",
  "src/lib/capability/engine/improvement-runtime/view-air1.ts",
  "src/lib/capability/engine/improvement-runtime/commits-air1.ts",
  "src/components/capability/ImprovementRuntimeControlPlane.tsx",
  "src/components/capability/improvement-runtime-v1-data.ts",
  "scripts/improvement-runtime-v1.ts",
  "scripts/improvement-runtime-v1-view.ts",
  "scripts/improvement-runtime-v1-paths.ts",
  "scripts/check-improvement-runtime-v1.ts",
  "fixtures/capability/air-1-prereg.json",
  "fixtures/capability/air-1-p1.json",
  "fixtures/capability/air-1-durable-p1.json",
  "fixtures/capability/air-1.json",
  "fixtures/capability/air-1-durable-final.json",
];

/** Existing files AIR-1 edits (additive only). */
export const AIR1_EDITED_FILES: readonly string[] = [
  "package.json", // + improvement-runtime:v1, improvement-runtime:v1:view, check:improvement-runtime-v1
  "src/app/workbench/workspace/page.tsx", // + import and render of the control-plane section (2 lines)
];

/**
 * Earlier check scripts edited with listed, additive lines only: an AIR-1 import plus one line removing the AIR-1 files
 * (and its two additive edits) from their changed-file sets, or one seed-scan allowlist line for the AIR-1 fixtures
 * (their measured floats and hashes happen to contain earlier seeds' digits; they are not seeds).
 */
export const AIR1_GUARD_EDITS: readonly string[] = [
  "scripts/check-agent-runtime-ar61a.ts", // + AR61A_END pin (range pinned to AR61_END..AR61A_END, same pattern as AR-6.1's AR61_END pin)
  "scripts/check-agent-runtime.ts",
  "scripts/check-improvement-engine.ts",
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
];
