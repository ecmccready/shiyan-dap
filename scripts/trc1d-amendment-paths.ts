/**
 * TRC-1 + ACVR-2 Amendment D: its new files, its additive edits of existing files and its guard edits, DECLARED BEFORE
 * AMENDMENT D'S SEAL AND RESULTS. The Amendment D section renders on the existing /workbench/workspace route after
 * Amendment C's section and links back into the pipeline. Earlier checks import this list so Amendment D's files do not
 * count against their own milestone rules. No earlier milestone file (TRC-1, #113, #114 and #115 included) is edited
 * apart from the listed additive guard lines.
 */
export const TRC1D_FIXTURES: readonly string[] = [
  "fixtures/capability/trc1-acvr2d/p1.json",
  "fixtures/capability/trc1-acvr2d/policy-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2d/policy-journal-p1.jsonl",
  "fixtures/capability/trc1-acvr2d/prereg.json",
  "fixtures/capability/trc1-acvr2d/result.json",
  "fixtures/capability/trc1-acvr2d/unit-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2d/unit-journal-p1.jsonl",
];
export const TRC1D_PATHS: readonly string[] = [
  ...TRC1D_FIXTURES,
  "scripts/trc1d/trc1-acvr2d.ts",
  "scripts/trc1d/check-trc1-acvr2d-tdd.ts",
  "scripts/trc1d-post/trc1-acvr2d-view.ts",
  "scripts/trc1d-post/check-trc1-acvr2d.ts",
  "scripts/trc1d-amendment-paths.ts",
  "src/components/capability/TetrahedralACVR2DSection.tsx",
  "src/components/capability/trc1-acvr2d-data.ts",
  "src/lib/capability/engine/trc1d/prereg-d.ts",
  "src/lib/capability/engine/trc1d/protocol-d.ts",
  "src/lib/capability/engine/trc1d/smoke-d.ts",
  "src/lib/capability/engine/trc1d/taken-d.ts",
  "src/lib/capability/engine/trc1d/workspace/gates-d.ts",
  "src/lib/capability/engine/trc1d/workspace/learn-policy-d.ts",
  "src/lib/capability/engine/trc1d/workspace/oversight-d.ts",
  "src/workbench/execution-d/executor-d.ts",
];
/** Existing files Amendment D edits (additive only). */
export const TRC1D_EDITED_FILES: readonly string[] = [
  "package.json", // + trc1-acvr2d, check:trc1-acvr2d-tdd, trc1-acvr2d:view, check:trc1-acvr2d
  "src/app/workbench/workspace/page.tsx", // + import and render of the Amendment D section after Amendment C's (2 lines)
];
/**
 * Earlier check scripts edited with listed, additive guard lines only, next to Amendment C's guard lines with the same
 * convention (an import plus one line removing Amendment D's files from their changed-file sets, and/or one seed-scan
 * allow line for Amendment D's fixtures), plus #113's, #114's and #115's own diff-scope checks (one import + one allow
 * line each). TRC-1's check-trc1-acvr1.ts is NOT edited. Known, disclosed consequence: #115's check-trc1-acvr2c fails
 * its guard-file checks (additive-tag, seed-allow, guard-lines-at-seal) and its protected-fixture check, and #114's
 * check keeps failing the same checks it failed after #115, because Amendment D adds lines to the same files the same
 * way #115 affected #114's check.
 */
export const TRC1D_GUARD_EDITS: readonly string[] = [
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
  "scripts/validation/check-trc1-acvr2.ts",
  "scripts/validation/check-trc1-acvr2b.ts",
  "scripts/validation/check-trc1-acvr2c.ts",
];
