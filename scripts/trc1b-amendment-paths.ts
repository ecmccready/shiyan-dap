/**
 * TRC-1 + ACVR-2 Amendment B: its new files, its additive edits of existing files and its guard edits, DECLARED BEFORE
 * AMENDMENT B'S SEAL AND RESULTS. The Amendment B section renders on the existing /workbench/workspace route after
 * Amendment A's section and links back into the pipeline. Earlier checks import this list so Amendment B's files do not
 * count against their own milestone rules. No earlier milestone file (TRC-1 and #113 included) is edited apart from the
 * listed additive guard lines.
 */
export const TRC1B_FIXTURES: readonly string[] = [
  "fixtures/capability/trc1-acvr2b/p1.json",
  "fixtures/capability/trc1-acvr2b/policy-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2b/policy-journal-p1.jsonl",
  "fixtures/capability/trc1-acvr2b/prereg.json",
  "fixtures/capability/trc1-acvr2b/result.json",
  "fixtures/capability/trc1-acvr2b/unit-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2b/unit-journal-p1.jsonl",
];
export const TRC1B_PATHS: readonly string[] = [
  ...TRC1B_FIXTURES,
  "scripts/trc1b/trc1-acvr2b.ts",
  "scripts/trc1b-post/trc1-acvr2b-view.ts",
  "scripts/trc1b-post/commits-b.ts",
  "scripts/trc1b-amendment-paths.ts",
  "scripts/validation/check-trc1-acvr2b-tdd.ts",
  "scripts/validation/check-trc1-acvr2b.ts",
  "src/components/capability/TetrahedralACVR2BSection.tsx",
  "src/components/capability/trc1-acvr2b-data.ts",
  "src/lib/capability/engine/trc1b/engine-b.ts",
  "src/lib/capability/engine/trc1b/prereg-b.ts",
  "src/lib/capability/engine/trc1b/probes-b.ts",
  "src/lib/capability/engine/trc1b/protocol-b.ts",
  "src/lib/capability/engine/trc1b/smoke-b.ts",
  "src/lib/capability/engine/trc1b/store-b.ts",
  "src/lib/capability/engine/trc1b/taken-b.ts",
  "src/lib/capability/engine/trc1b/workspace/gates-b.ts",
  "src/lib/capability/engine/trc1b/workspace/learn-policy-b.ts",
  "src/workbench/execution-b/executor-b.ts",
];
/** Existing files Amendment B edits (additive only). */
export const TRC1B_EDITED_FILES: readonly string[] = [
  "package.json", // + trc1-acvr2b, check:trc1-acvr2b-tdd, trc1-acvr2b:view, check:trc1-acvr2b
  "src/app/workbench/workspace/page.tsx", // + import and render of the Amendment B section after Amendment A's (2 lines)
];
/**
 * Earlier check scripts edited with listed, additive guard lines only (next to Amendment A's guard lines, same
 * convention): an import plus one line removing Amendment B's files from their changed-file sets, and/or one seed-scan
 * allow line for Amendment B's fixtures. Plus #113's own diff-scope check (one import + one allow line). TRC-1's check-trc1-acvr1.ts is NOT edited: its
 * history-diff checks already fail on main since #113 (5 of 36), and editing it would also break #113's check that
 * TRC-1's path list is byte-identical. Known, disclosed consequence: #113's check-trc1-acvr2 fails its three
 * guard-file checks (additive-tag, seed-allow, guard-lines-at-seal) and, after the page edit, its page two-line check,
 * because Amendment B adds lines to the same files - the same way #113 affected TRC-1's check.
 */
export const TRC1B_GUARD_EDITS: readonly string[] = [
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
];
