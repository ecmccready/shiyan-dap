/**
 * TRC-1 + ACVR-1: its new files, its additive edits of existing files and its guard edits. The TRC-1 section renders on
 * the existing /workbench/workspace route after AIR-2A's section (added lines there). Earlier checks import this list so
 * the TRC-1 files do not count against their own milestone rules. No earlier milestone's files are edited apart from the
 * listed additive guard lines.
 */
export const TRC1_PATHS: readonly string[] = [
  "fixtures/capability/trc1-acvr1-journal-final.jsonl",
  "fixtures/capability/trc1-acvr1-journal-p1.jsonl",
  "fixtures/capability/trc1-acvr1-p1.json",
  "fixtures/capability/trc1-acvr1-prereg.json",
  "fixtures/capability/trc1-acvr1.json",
  "scripts/check-trc1-acvr1-tdd.ts",
  "scripts/check-trc1-acvr1.ts",
  "scripts/trc1-acvr1-paths.ts",
  "scripts/trc1-acvr1-view.ts",
  "scripts/trc1-acvr1.ts",
  "src/components/capability/TetrahedralRecursiveCompositionTRC1.tsx",
  "src/components/capability/trc1-acvr1-data.ts",
  "src/lib/capability/engine/trc1/acvr-trc1.ts",
  "src/lib/capability/engine/trc1/air2a-adapter-trc1.ts",
  "src/lib/capability/engine/trc1/algebra-trc1.ts",
  "src/lib/capability/engine/trc1/arms-trc1.ts",
  "src/lib/capability/engine/trc1/commits-trc1.ts",
  "src/lib/capability/engine/trc1/compress-trc1.ts",
  "src/lib/capability/engine/trc1/contract-trc1.ts",
  "src/lib/capability/engine/trc1/evaluate-trc1.ts",
  "src/lib/capability/engine/trc1/prereg-trc1.ts",
  "src/lib/capability/engine/trc1/probes-trc1.ts",
  "src/lib/capability/engine/trc1/protocol-trc1.ts",
  "src/lib/capability/engine/trc1/scp4d-interface-trc1.ts",
  "src/lib/capability/engine/trc1/self-trc1.ts",
  "src/lib/capability/engine/trc1/taken-trc1.ts",
  "src/lib/capability/engine/trc1/tetra-trc1.ts",
  "src/lib/capability/engine/trc1/v14-adapter-trc1.ts",
  "src/lib/capability/engine/trc1/view-trc1.ts",
  "src/lib/capability/engine/trc1/workloads-trc1.ts",
];

/** Existing files TRC-1 edits (additive only). */
export const TRC1_EDITED_FILES: readonly string[] = [
  "package.json", // + trc1-acvr1, trc1-acvr1:view, check:trc1-acvr1-tdd, check:trc1-acvr1
  "src/app/workbench/workspace/page.tsx", // + import and render of the TRC-1 section after AIR-2A's (2 lines)
];

/** TRC-1 fixtures declared for the seed-scan allow lines (measured floats and hashes may contain earlier seeds' digits; not seeds). Declared before the guard lines were written; disclosed in NOTES_TRC1 N6. */
export const TRC1_FIXTURES: readonly string[] = [
  "fixtures/capability/trc1-acvr1-journal-final.jsonl",
  "fixtures/capability/trc1-acvr1-journal-p1.jsonl",
  "fixtures/capability/trc1-acvr1-p1.json",
  "fixtures/capability/trc1-acvr1-prereg.json",
  "fixtures/capability/trc1-acvr1.json",
];

/**
 * Earlier check scripts edited with listed, additive guard lines only (next to AIR-2A's lines): a TRC-1 import plus one
 * line removing the TRC-1 files from their changed-file sets, and/or one seed-scan allowlist line for the TRC-1 fixtures.
 */
export const TRC1_GUARD_EDITS: readonly string[] = [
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
