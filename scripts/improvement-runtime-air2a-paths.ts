/**
 * AIR-2A (Amendment A to AIR-2, cross-environment transfer with capacity calibration): its new files, its edits of
 * existing files and its guard edits. The AIR-2A section renders on the existing /workbench/workspace route after AIR-2's
 * section (added lines there). Earlier checks import this list so the AIR-2A files do not count against their own
 * milestone rules. AIR-2's, AIR-1A's and AIR-1's files are NOT edited (pinned byte-identical as history).
 */
export const AIR2A_PATHS: readonly string[] = [
  "src/lib/capability/engine/improvement-runtime/protocol-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/backend-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/transfer-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/runtime-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/probes-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/evaluate-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/shortfall-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/prereg-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/view-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/commits-air2a.ts",
  "src/components/capability/CrossEnvironmentTransferAmendmentA.tsx",
  "src/components/capability/improvement-runtime-air2a-data.ts",
  "scripts/improvement-runtime-air2a.ts",
  "scripts/improvement-runtime-air2a-view.ts",
  "scripts/improvement-runtime-air2a-paths.ts",
  "scripts/check-improvement-runtime-air2a.ts",
  "fixtures/capability/air-2a-prereg.json",
  "fixtures/capability/air-2a-p1.json",
  "fixtures/capability/air-2a-durable-p1.json",
  "fixtures/capability/air-2a.json",
  "fixtures/capability/air-2a-durable-final.json",
];

/** Existing files AIR-2A edits (additive only). */
export const AIR2A_EDITED_FILES: readonly string[] = [
  "package.json", // + improvement-runtime:air2a, improvement-runtime:air2a:view, check:improvement-runtime-air2a
  "src/app/workbench/workspace/page.tsx", // + import and render of the AIR-2A section after AIR-2's (2 lines)
];

/**
 * Earlier check scripts edited with listed, additive guard lines only (next to AIR-2's lines): an AIR-2A import plus one
 * line removing the AIR-2A files from their changed-file sets, and/or one seed-scan allowlist line for the AIR-2A fixtures.
 * AIR-2's, AIR-1A's and AIR-1's own checks are pinned byte-identical as history and are NOT edited.
 */
export const AIR2A_GUARD_EDITS: readonly string[] = [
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
