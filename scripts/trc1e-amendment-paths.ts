/**
 * TRC-1 + ACVR-2 Amendment E: its new files, its additive edits of existing files and its guard edits, DECLARED BEFORE
 * AMENDMENT E'S SEAL AND RESULTS. The Amendment E section renders on the existing /workbench/workspace route after
 * Amendment D's section and links back into the pipeline. Earlier checks import this list so Amendment E's files do not
 * count against their own milestone rules. No earlier milestone file (TRC-1, #113, #114, #115 and #116 included) is
 * edited apart from the listed additive guard lines.
 */
export const TRC1E_FIXTURES: readonly string[] = [
  "fixtures/capability/trc1-acvr2e/p1.json",
  "fixtures/capability/trc1-acvr2e/policy-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2e/policy-journal-p1.jsonl",
  "fixtures/capability/trc1-acvr2e/prereg.json",
  "fixtures/capability/trc1-acvr2e/result.json",
  "fixtures/capability/trc1-acvr2e/unit-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2e/unit-journal-p1.jsonl",
];
export const TRC1E_PATHS: readonly string[] = [
  ...TRC1E_FIXTURES,
  "scripts/trc1e/trc1-acvr2e.ts",
  "scripts/trc1e/check-trc1-acvr2e-tdd.ts",
  "scripts/trc1e-post/trc1-acvr2e-view.ts",
  "scripts/trc1e-post/check-trc1-acvr2e.ts",
  "scripts/trc1e-amendment-paths.ts",
  "src/components/capability/TetrahedralACVR2ESection.tsx",
  "src/components/capability/trc1-acvr2e-data.ts",
  "src/lib/capability/engine/trc1e/prereg-e.ts",
  "src/lib/capability/engine/trc1e/protocol-e.ts",
  "src/lib/capability/engine/trc1e/smoke-e.ts",
  "src/lib/capability/engine/trc1e/taken-e.ts",
  "src/lib/capability/engine/trc1e/workspace/gates-e.ts",
  "src/lib/capability/engine/trc1e/workspace/learn-policy-e.ts",
  "src/lib/capability/engine/trc1e/workspace/oversight-e.ts",
  "src/workbench/execution-e/executor-e.ts",
];
/** Existing files Amendment E edits (additive only). */
export const TRC1E_EDITED_FILES: readonly string[] = [
  "package.json", // + trc1-acvr2e, check:trc1-acvr2e-tdd, trc1-acvr2e:view, check:trc1-acvr2e (4 lines, post-run)
  "src/app/workbench/workspace/page.tsx", // + import and render of the Amendment E section after Amendment D's (2 lines, post-run)
];
/**
 * Earlier check scripts edited with listed, additive guard lines only, next to Amendment D's guard lines with the same
 * convention (an import plus one line removing Amendment E's files from their changed-file sets, and/or one seed-scan
 * allow line for Amendment E's fixtures), plus #113's, #114's, #115's and #116's own diff-scope checks (one import + one
 * allow line each). TRC-1's check-trc1-acvr1.ts is NOT edited.
 */
export const TRC1E_GUARD_EDITS: readonly string[] = [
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
  "scripts/trc1d-post/check-trc1-acvr2d.ts",
];
/**
 * EVERY expected effect of Amendment E on earlier checks, declared before the seal (verified by a trial run of each
 * earlier check with the guard lines AND a trial of the post-run page.tsx and package.json edits, both before the seal;
 * see TRC1E_EXPECTED_EFFECTS_NOTE). Cause key: G = an Amendment E guard line added to a file the check requires to carry
 * only its own amendment's lines; P = the 2 added page.tsx lines; K = the 4 added package.json lines; F = Amendment E's
 * fixtures under fixtures/ (outside that check's own fixture list).
 */
export const TRC1E_EXPECTED_EFFECTS: readonly { readonly check: string; readonly failing: readonly string[]; readonly cause: string }[] = [
  { check: "check:trc1-acvr2 (#113)", failing: ["no protected path ... changed", "guard edits are additive amendment lines only", "seed-scan allow lines list exactly the declared amendment fixtures", "the paths file and guard lines were committed before the seal", "page.tsx: two added lines (import + render), nothing removed"], cause: "unchanged set of 5 already failing after #114-#116 (F, G, G, G, P); Amendment E adds no new failing check" },
  { check: "check:trc1-acvr2b (#114)", failing: ["no protected path ... changed", "guard edits are additive Amendment B lines only", "seed-scan allow lines list exactly Amendment B's fixtures", "the paths file and guard lines were committed before the seal", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "unchanged set of 6 already failing after #115-#116 (F, G, G, G, P, K); no new failing check" },
  { check: "check:trc1-acvr2c (#115)", failing: ["no protected path ... changed", "guard edits are additive Amendment C lines only", "seed-scan allow lines list exactly Amendment C's fixtures", "the paths file and guard lines were committed before the seal", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "unchanged set of 6 already failing after #116 (F, G, G, G, P, K); no new failing check" },
  { check: "check:trc1-acvr2d (#116)", failing: ["no protected path (level4, hw/scp4d, Global Misdiagnosis, ROE, README, licensing, earlier fixtures) changed", "guard edits are additive Amendment D lines only", "seed-scan allow lines list exactly Amendment D's fixtures", "the paths file and guard lines were committed in the seal commit, before results", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "NEW with Amendment E: 6 of 41 (F at seal; G, G, G at seal; P and K after the post-run page commit), the same effect #116 had on #115's check" },
  { check: "check:agent-runtime and check:virtual-silicon v0, v0.1, v0.2, v0.4-v1.4 (incl. 1.1a, 1.2a, 1.3a)", failing: [], cause: "no new failing check: their changed-file sets drop Amendment E's paths, edited files and guard edits (G lines), and the seed scans allow Amendment E's fixtures; check:virtual-silicon-v1.0 (3 of 51: fresh-seed text scan, route deleted / renamed, new route) and check:virtual-silicon-v1.1a (1 of 33: amendment-seed text scan) already fail at #116's merge commit 66796108 (verified before the seal) and stay as they are" },
  { check: "check:trc1-acvr1 (TRC-1) and every other check script", failing: [], cause: "no effect expected (not edited); confirmed by the full suite run after the push" },
];
export const TRC1E_EXPECTED_EFFECTS_NOTE = "Expected effects are taken from trial runs before the seal and are re-verified by the full suite after the push; a difference is disclosed in the PR.";
