/**
 * TRC-1 + ACVR-2 Amendment C: its new files, its additive edits of existing files and its guard edits, DECLARED BEFORE
 * AMENDMENT C'S SEAL AND RESULTS. The Amendment C section renders on the existing /workbench/workspace route after
 * Amendment B's section and links back into the pipeline. Earlier checks import this list so Amendment C's files do not
 * count against their own milestone rules. No earlier milestone file (TRC-1, #113 and #114 included) is edited apart
 * from the listed additive guard lines.
 */
export const TRC1C_FIXTURES: readonly string[] = [
  "fixtures/capability/trc1-acvr2c/p1.json",
  "fixtures/capability/trc1-acvr2c/policy-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2c/policy-journal-p1.jsonl",
  "fixtures/capability/trc1-acvr2c/prereg.json",
  "fixtures/capability/trc1-acvr2c/result.json",
  "fixtures/capability/trc1-acvr2c/unit-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2c/unit-journal-p1.jsonl",
];
export const TRC1C_PATHS: readonly string[] = [
  ...TRC1C_FIXTURES,
  "scripts/trc1c/trc1-acvr2c.ts",
  "scripts/trc1c-post/trc1-acvr2c-view.ts",
  "scripts/trc1c-amendment-paths.ts",
  "scripts/validation/check-trc1-acvr2c-tdd.ts",
  "scripts/validation/check-trc1-acvr2c.ts",
  "src/components/capability/TetrahedralACVR2CSection.tsx",
  "src/components/capability/trc1-acvr2c-data.ts",
  "src/lib/capability/engine/trc1c/enterprise-c.ts",
  "src/lib/capability/engine/trc1c/prereg-c.ts",
  "src/lib/capability/engine/trc1c/protocol-c.ts",
  "src/lib/capability/engine/trc1c/smoke-c.ts",
  "src/lib/capability/engine/trc1c/taken-c.ts",
  "src/lib/capability/engine/trc1c/workspace/gates-c.ts",
  "src/lib/capability/engine/trc1c/workspace/learn-policy-c.ts",
  "src/lib/capability/engine/trc1c/workspace/oversight-c.ts",
  "src/workbench/execution-c/executor-c.ts",
];
/** Existing files Amendment C edits (additive only). */
export const TRC1C_EDITED_FILES: readonly string[] = [
  "package.json", // + trc1-acvr2c, check:trc1-acvr2c-tdd, trc1-acvr2c:view, check:trc1-acvr2c
  "src/app/workbench/workspace/page.tsx", // + import and render of the Amendment C section after Amendment B's (2 lines)
];
/**
 * Earlier check scripts edited with listed, additive guard lines only, next to Amendment B's guard lines with the same
 * convention (an import plus one line removing Amendment C's files from their changed-file sets, and/or one seed-scan
 * allow line for Amendment C's fixtures), plus #113's and #114's own diff-scope checks (one import + one allow line
 * each). TRC-1's check-trc1-acvr1.ts is NOT edited. Known, disclosed consequence: #114's check-trc1-acvr2b fails its
 * guard-file checks (additive-tag, seed-allow, guard-lines-at-seal) and its page check, because Amendment C adds lines to
 * the same files, the same way #114 affected #113's check and #113 affected TRC-1's.
 */
export const TRC1C_GUARD_EDITS: readonly string[] = [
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
];
