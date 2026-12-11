/**
 * TRC-1 Protocol Clarification: its new files, its additive edits of existing files and its guard edits. The clarification
 * is a reporting protocol only (no measurement, no fixture, no benchmark drive); its section renders on the existing
 * /workbench/workspace route after Amendment I's section and links back into the pipeline. Earlier check scripts import this
 * list so the clarification's files do not count against their own milestone rules, with the same minimal additive guard
 * pattern as Amendment I (an import plus one line removing or allowing these paths). No earlier milestone file, fixture,
 * engine, generated report data or document is edited. The clarification is stacked on origin/main at 2447e3b6, which
 * already contains #121 (merge e588df44).
 */
export const TRC1PC_PATHS: readonly string[] = [
  "docs/trc-1-protocol-clarification.md",
  "scripts/check-trc1-protocol-clarification.ts",
  "scripts/trc1-protocol-clarification-paths.ts",
  "src/components/capability/TetrahedralProtocolClarificationSection.tsx",
  "src/lib/trc1-protocol-clarification/spec.ts",
];
/** Existing files the clarification edits (additive only). */
export const TRC1PC_EDITED_FILES: readonly string[] = [
  "package.json", // + check:trc1-protocol-clarification (1 line)
  "src/app/workbench/workspace/page.tsx", // + import and render of the clarification section after Amendment I's (2 lines)
];
/** Earlier check scripts edited with listed, additive guard lines only (an import and one allow or delete line each). */
export const TRC1PC_GUARD_EDITS: readonly string[] = [
  "scripts/check-agent-runtime.ts",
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
  "scripts/trc1d-post/check-trc1-acvr2d.ts",
  "scripts/trc1e-post/check-trc1-acvr2e.ts",
  "scripts/trc1f-post/check-trc1-acvr2f.ts",
  "scripts/trc1g-post/check-trc1-acvr2g.ts",
  "scripts/trc1h-post/check-trc1-acvr2h.ts",
  "scripts/trc1i-post/check-trc1-acvr2i.ts",
];
/**
 * EVERY expected effect of the clarification on earlier checks, from trial runs of each earlier check on origin/main
 * (2447e3b6) and on this branch, run before the push. Cause key: G = the check pins guard files to its own seal commit and
 * they now carry this clarification's guard lines; P = page.tsx carries this clarification's 2 added lines; K = package.json
 * carries this clarification's 1 added line.
 */
export const TRC1PC_EXPECTED_EFFECTS: readonly { readonly check: string; readonly before: string; readonly after: string; readonly newlyFailing: readonly string[] }[] = [
  { check: "check:trc1-acvr2i (#121)", before: "54 passed, 0 failed", after: "51 passed, 3 failed", newlyFailing: ["the paths file (with every expected effect on earlier checks) and guard lines were committed in the seal commit, before results (G)", "page.tsx: two added lines (import + render), nothing removed (P)", "package.json: additive script lines only (K)"] },
  { check: "check:trc1-acvr2 (#113)", before: "34 passed, 5 failed", after: "33 passed, 6 failed", newlyFailing: ["package.json: additive script lines only (K)"] },
  { check: "check:trc1-acvr2b through check:trc1-acvr2h (#114-#120), check:agent-runtime, check:virtual-silicon v0 through v1.4, check:trc1-acvr1", before: "same pass and fail sets as origin/main", after: "same pass and fail sets as origin/main (their long-standing failures are unchanged)", newlyFailing: [] },
];
