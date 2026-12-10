/**
 * TRC-1 Amendment A: its new files, its additive edits of existing files and its guard edits, DECLARED BEFORE ANY
 * AMENDMENT RESULT (committed before the seal). The amendment section renders on the existing /workbench/workspace route
 * after TRC-1's section. Earlier checks import this list so the amendment files do not count against their own milestone
 * rules. No earlier milestone file (TRC-1 included) is edited apart from the listed additive guard lines.
 */
export const TRC1A_PATHS: readonly string[] = [
  "fixtures/capability/trc1a-cost-amendment-journal-final.jsonl",
  "fixtures/capability/trc1a-cost-amendment-journal-p1.jsonl",
  "fixtures/capability/trc1a-cost-amendment-p1.json",
  "fixtures/capability/trc1a-cost-amendment-prereg.json",
  "fixtures/capability/trc1a-cost-amendment.json",
  "scripts/check-trc1a-tdd.ts",
  "scripts/check-trc1a.ts",
  "scripts/trc1a-cost-amendment-paths.ts",
  "scripts/trc1a-cost-amendment-view.ts",
  "scripts/trc1a-cost-amendment.ts",
  "src/components/capability/TetrahedralCostAmendmentTRC1A.tsx",
  "src/components/capability/trc1a-cost-amendment-data.ts",
  "src/lib/capability/engine/trc1a/arms-trc1a.ts",
  "src/lib/capability/engine/trc1a/commits-trc1a.ts",
  "src/lib/capability/engine/trc1a/learn-trc1a.ts",
  "src/lib/capability/engine/trc1a/prereg-trc1a.ts",
  "src/lib/capability/engine/trc1a/probes-trc1a.ts",
  "src/lib/capability/engine/trc1a/protocol-trc1a.ts",
  "src/lib/capability/engine/trc1a/self-trc1a.ts",
  "src/lib/capability/engine/trc1a/smoke-trc1a.ts",
  "src/lib/capability/engine/trc1a/taken-trc1a.ts",
  "src/lib/capability/engine/trc1a/view-trc1a.ts",
];

/** Existing files the amendment edits (additive only). */
export const TRC1A_EDITED_FILES: readonly string[] = [
  "package.json", // + trc1a-cost-amendment, trc1a-cost-amendment:view, check:trc1a-tdd, check:trc1a
  "src/app/workbench/workspace/page.tsx", // + import and render of the amendment section after TRC-1's (2 lines)
];

/** Amendment fixtures declared for the seed-scan allow lines (measured floats and hashes may contain earlier seeds' digits; they are not seeds). */
export const TRC1A_FIXTURES: readonly string[] = [
  "fixtures/capability/trc1a-cost-amendment-journal-final.jsonl",
  "fixtures/capability/trc1a-cost-amendment-journal-p1.jsonl",
  "fixtures/capability/trc1a-cost-amendment-p1.json",
  "fixtures/capability/trc1a-cost-amendment-prereg.json",
  "fixtures/capability/trc1a-cost-amendment.json",
];

/**
 * Earlier check scripts edited with listed, additive guard lines only (next to TRC-1's guard lines, same convention): an
 * amendment import plus one line removing the amendment files from their changed-file sets, and/or one seed-scan allow
 * line for the amendment fixtures. These are exactly the scripts TRC-1 itself guarded.
 */
export const TRC1A_GUARD_EDITS: readonly string[] = [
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
