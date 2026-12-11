/**
 * TRC-1 + ACVR-2 Amendment F: its new files, its additive edits of existing files and its guard edits, DECLARED BEFORE
 * AMENDMENT F'S SEAL AND RESULTS. The Amendment F section renders on the existing /workbench/workspace route after
 * Amendment E's section and links back into the pipeline. Earlier checks import this list so Amendment F's files do not
 * count against their own milestone rules. No earlier milestone file (TRC-1, #113, #114, #115, #116 and #117 included) is
 * edited apart from the listed additive guard lines.
 */
export const TRC1F_FIXTURES: readonly string[] = [
  "fixtures/capability/trc1-acvr2f/p1.json",
  "fixtures/capability/trc1-acvr2f/policy-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2f/policy-journal-p1.jsonl",
  "fixtures/capability/trc1-acvr2f/prereg.json",
  "fixtures/capability/trc1-acvr2f/result.json",
  "fixtures/capability/trc1-acvr2f/unit-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2f/unit-journal-p1.jsonl",
];
export const TRC1F_PATHS: readonly string[] = [
  ...TRC1F_FIXTURES,
  "scripts/trc1f/trc1-acvr2f.ts",
  "scripts/trc1f/check-trc1-acvr2f-tdd.ts",
  "scripts/trc1f-post/trc1-acvr2f-view.ts",
  "scripts/trc1f-post/check-trc1-acvr2f.ts",
  "scripts/trc1f-amendment-paths.ts",
  "src/components/capability/TetrahedralACVR2FSection.tsx",
  "src/components/capability/trc1-acvr2f-data.ts",
  "src/lib/capability/engine/trc1f/prereg-f.ts",
  "src/lib/capability/engine/trc1f/protocol-f.ts",
  "src/lib/capability/engine/trc1f/smoke-f.ts",
  "src/lib/capability/engine/trc1f/taken-f.ts",
  "src/lib/capability/engine/trc1f/workspace/gates-f.ts",
  "src/lib/capability/engine/trc1f/workspace/learn-policy-f.ts",
  "src/lib/capability/engine/trc1f/workspace/oversight-f.ts",
  "src/workbench/execution-f/executor-f.ts",
];
/** Existing files Amendment F edits (additive only). */
export const TRC1F_EDITED_FILES: readonly string[] = [
  "package.json", // + trc1-acvr2f, check:trc1-acvr2f-tdd, trc1-acvr2f:view, check:trc1-acvr2f (4 lines, post-run)
  "src/app/workbench/workspace/page.tsx", // + import and render of the Amendment F section after Amendment E's (2 lines, post-run)
];
/**
 * Earlier check scripts edited with listed, additive guard lines only, next to Amendment E's guard lines with the same
 * convention (an import plus one line removing Amendment F's files from their changed-file sets, and/or one seed-scan
 * allow line for Amendment F's fixtures), plus #113's-#117's own diff-scope checks (one import + one allow line each).
 * TRC-1's check-trc1-acvr1.ts is NOT edited.
 */
export const TRC1F_GUARD_EDITS: readonly string[] = [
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
  "scripts/trc1e-post/check-trc1-acvr2e.ts",
];
/**
 * EVERY expected effect of Amendment F on earlier checks, declared before the seal (from trial runs of each earlier check
 * with the guard lines AND with the post-run page.tsx and package.json edits, both before the seal). Cause key: G = an
 * Amendment F guard line added to a file the check requires to carry only its own amendment's lines; P = the 2 added
 * page.tsx lines; K = the 4 added package.json lines; F = Amendment F's fixtures under fixtures/.
 */
export const TRC1F_EXPECTED_EFFECTS: readonly { readonly check: string; readonly failing: readonly string[]; readonly cause: string }[] = [
  { check: "check:trc1-acvr2 (#113)", failing: ["no protected path ... changed", "guard edits are additive amendment lines only", "seed-scan allow lines list exactly the declared amendment fixtures", "the paths file and guard lines were committed before the seal", "page.tsx: two added lines (import + render), nothing removed"], cause: "unchanged set of 5 already failing at main e1fb0349 (F, G, G, G, P); Amendment F adds no new failing check (trial: 34 passed, 5 failed)" },
  { check: "check:trc1-acvr2b (#114)", failing: ["no protected path ... changed", "guard edits are additive Amendment B lines only", "seed-scan allow lines list exactly Amendment B's fixtures", "the paths file and guard lines were committed before the seal", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "unchanged set of 6 already failing at main e1fb0349 (F, G, G, G, P, K); no new failing check (trial: 31 passed, 6 failed)" },
  { check: "check:trc1-acvr2c (#115)", failing: ["no protected path ... changed", "guard edits are additive Amendment C lines only", "seed-scan allow lines list exactly Amendment C's fixtures", "the paths file and guard lines were committed before the seal", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "unchanged set of 6 already failing at main e1fb0349 (F, G, G, G, P, K); no new failing check (trial: 33 passed, 6 failed)" },
  { check: "check:trc1-acvr2d (#116)", failing: ["no protected path (level4, hw/scp4d, Global Misdiagnosis, ROE, README, licensing, earlier fixtures) changed", "guard edits are additive Amendment D lines only", "seed-scan allow lines list exactly Amendment D's fixtures", "the paths file and guard lines were committed in the seal commit, before results", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "unchanged set of 6 already failing at main e1fb0349 (F, G, G, G, P, K); no new failing check (trial: 35 passed, 6 failed)" },
  { check: "check:trc1-acvr2e (#117)", failing: ["no protected path (level4, hw/scp4d, Global Misdiagnosis, ROE, README, licensing, earlier fixtures) changed", "guard edits are additive Amendment E lines only", "seed-scan allow lines list exactly Amendment E's fixtures", "the paths file (with every expected effect on earlier checks) and guard lines were committed in the seal commit, before results", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "NEW with Amendment F: 6 of 44 (G, G, G at seal; P and K after the post-run page commit; F once Amendment F's fixtures exist after the drive; the trial before the fixtures existed gave 39 passed, 5 failed), the same effect #117 had on #116's check" },
  { check: "check:agent-runtime and check:virtual-silicon v0, v0.1, v0.2, v0.4, v0.5, v0.7-v0.9, v1.1, v1.2, v1.2a, v1.3, v1.3a, v1.4", failing: [], cause: "no new failing check: their changed-file sets drop Amendment F's paths, edited files and guard edits (G lines), and the seed scans that carry allow lines allow Amendment F's fixtures (trial: all pass)" },
  { check: "check:virtual-silicon v0.3, v0.6, v1.0 and v1.1a", failing: ["v0.3: place-and-route and RTL simulation replay matches the companion", "v0.3: fresh seeds have no prior occurrence outside the V0.3 schedule", "v0.6: fresh seeds have no prior occurrence outside the V0.6 schedule", "v1.0: fresh seeds have no prior occurrence outside the V1.0 schedule (text scan)", "v1.0: no existing src/app/**/page.tsx route was deleted or renamed", "v1.0: no new route was added", "v1.1a: amendment seeds have no occurrence outside the amendment schedule (text scan)"], cause: "already failing at main e1fb0349, verified before the seal in a clean detached worktree of main with the same items; v0.6's item cites fixtures/capability/trc1-acvr2e/result.json (5182141), an effect of #117's fixtures that #117's declared list did not name. These four checks carry no seed-scan allow mechanism, so Amendment F's fixtures may add further cited paths to these same already-failing text-scan items; no new failing item is expected, and the full suite after the push reports the cited paths" },
  { check: "check:trc1-acvr1 (TRC-1) and every other check script", failing: [], cause: "no effect expected (not edited); confirmed by the full suite run after the push" },
];
export const TRC1F_EXPECTED_EFFECTS_NOTE = "Expected effects are taken from trial runs before the seal and are re-verified by the full suite after the push; a difference is disclosed in the PR.";
