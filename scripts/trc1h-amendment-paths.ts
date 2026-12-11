/**
 * TRC-1 + ACVR-2 Amendment H: its new files, its additive edits of existing files and its guard edits, DECLARED BEFORE
 * AMENDMENT H'S SEAL AND RESULTS. The Amendment H section renders on the existing /workbench/workspace route after
 * Amendment G's section and links back into the pipeline. Earlier checks import this list so Amendment H's files do not
 * count against their own milestone rules. No earlier milestone file (TRC-1 and #113-#119 included) is edited apart from
 * the listed additive guard lines. Amendment H is stacked on #119's head (cursor/trc-1g-amendment, df337c5c), which is
 * not merged into main.
 */
export const TRC1H_FIXTURES: readonly string[] = [
  "fixtures/capability/trc1-acvr2h/p1.json",
  "fixtures/capability/trc1-acvr2h/policy-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2h/policy-journal-p1.jsonl",
  "fixtures/capability/trc1-acvr2h/prereg.json",
  "fixtures/capability/trc1-acvr2h/result.json",
  "fixtures/capability/trc1-acvr2h/unit-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2h/unit-journal-p1.jsonl",
];
export const TRC1H_PATHS: readonly string[] = [
  ...TRC1H_FIXTURES,
  "scripts/trc1h/trc1-acvr2h.ts",
  "scripts/trc1h/check-trc1-acvr2h-tdd.ts",
  "scripts/trc1h-post/trc1-acvr2h-view.ts",
  "scripts/trc1h-post/check-trc1-acvr2h.ts",
  "scripts/trc1h-amendment-paths.ts",
  "src/components/capability/TetrahedralACVR2HSection.tsx",
  "src/components/capability/trc1-acvr2h-data.ts",
  "src/lib/capability/engine/trc1h/prereg-h.ts",
  "src/lib/capability/engine/trc1h/protocol-h.ts",
  "src/lib/capability/engine/trc1h/smoke-h.ts",
  "src/lib/capability/engine/trc1h/taken-h.ts",
  "src/lib/capability/engine/trc1h/workspace/gates-h.ts",
  "src/lib/capability/engine/trc1h/workspace/oversight-h.ts",
];
/** Existing files Amendment H edits (additive only). */
export const TRC1H_EDITED_FILES: readonly string[] = [
  "package.json", // + trc1-acvr2h, check:trc1-acvr2h-tdd, trc1-acvr2h:view, check:trc1-acvr2h (4 lines, post-run)
  "src/app/workbench/workspace/page.tsx", // + import and render of the Amendment H section after Amendment G's (2 lines, post-run)
];
/**
 * Earlier check scripts edited with listed, additive guard lines only, next to Amendment G's guard lines with the same
 * convention (an import plus one line removing Amendment H's files from their changed-file sets, and/or one seed-scan
 * allow line for Amendment H's fixtures), plus #113's-#119's own diff-scope checks (one import + one allow line each;
 * #119's check-trc1-acvr2g.ts is new in this list). Amendment H's comments read "Amendment H (after Amendment G)".
 * TRC-1's check-trc1-acvr1.ts is NOT edited.
 */
export const TRC1H_GUARD_EDITS: readonly string[] = [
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
  "scripts/trc1f-post/check-trc1-acvr2f.ts",
  "scripts/trc1g-post/check-trc1-acvr2g.ts",
];
/**
 * EVERY expected effect of Amendment H on earlier checks, declared before the seal (from trial runs of each earlier check
 * with the guard lines AND with the post-run page.tsx and package.json edits, both before the seal). Cause key: G = an
 * Amendment H guard line added to a file the check requires to carry only its own amendment's lines; P = the 2 added
 * page.tsx lines; K = the 4 added package.json lines; F = Amendment H's fixtures under fixtures/; B = the check diffs
 * against its own base, so Amendment H's files count as changed.
 */
export const TRC1H_EXPECTED_EFFECTS: readonly { readonly check: string; readonly failing: readonly string[]; readonly cause: string }[] = [
  { check: "check:trc1-acvr2 (#113)", failing: ["no protected path ... changed", "guard edits are additive amendment lines only", "seed-scan allow lines list exactly the declared amendment fixtures", "the paths file and guard lines were committed before the seal", "page.tsx: two added lines (import + render), nothing removed"], cause: "unchanged set of 5 already failing at #119's head df337c5c (F, G, G, G, P); Amendment H adds no new failing check (trial: 34 passed, 5 failed)" },
  { check: "check:trc1-acvr2b (#114)", failing: ["no protected path ... changed", "guard edits are additive Amendment B lines only", "seed-scan allow lines list exactly Amendment B's fixtures", "the paths file and guard lines were committed before the seal", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "unchanged set of 6 already failing at df337c5c (F, G, G, G, P, K); no new failing check (trial: 31 passed, 6 failed)" },
  { check: "check:trc1-acvr2c (#115)", failing: ["no protected path ... changed", "guard edits are additive Amendment C lines only", "seed-scan allow lines list exactly Amendment C's fixtures", "the paths file and guard lines were committed before the seal", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "unchanged set of 6 already failing at df337c5c (F, G, G, G, P, K); no new failing check (trial: 33 passed, 6 failed)" },
  { check: "check:trc1-acvr2d (#116)", failing: ["no protected path (level4, hw/scp4d, Global Misdiagnosis, ROE, README, licensing, earlier fixtures) changed", "guard edits are additive Amendment D lines only", "seed-scan allow lines list exactly Amendment D's fixtures", "the paths file and guard lines were committed in the seal commit, before results", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "unchanged set of 6 already failing at df337c5c (F, G, G, G, P, K); no new failing check (trial: 35 passed, 6 failed)" },
  { check: "check:trc1-acvr2e (#117)", failing: ["no protected path (level4, hw/scp4d, Global Misdiagnosis, ROE, README, licensing, earlier fixtures) changed", "guard edits are additive Amendment E lines only", "seed-scan allow lines list exactly Amendment E's fixtures", "the paths file (with every expected effect on earlier checks) and guard lines were committed in the seal commit, before results", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "unchanged set of 6 already failing at df337c5c (F, G, G, G, P, K); no new failing check (trial: 38 passed, 6 failed)" },
  { check: "check:trc1-acvr2f (#118)", failing: ["no protected path (level4, hw/scp4d, Global Misdiagnosis, ROE, README, licensing, earlier fixtures) changed", "guard edits are additive Amendment F lines only", "seed-scan allow lines list exactly Amendment F's fixtures", "the paths file (with every expected effect on earlier checks) and guard lines were committed in the seal commit, before results", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "unchanged set of 6 already failing at df337c5c (F, G, G, G, P, K); no new failing check (trial: 41 passed, 6 failed)" },
  { check: "check:trc1-acvr2g (#119)", failing: ["no protected path (level4, hw/scp4d, Global Misdiagnosis, ROE, README, licensing, earlier fixtures) changed", "guard edits are additive Amendment G lines only", "seed-scan allow lines list exactly Amendment G's fixtures", "the paths file (with every expected effect on earlier checks) and guard lines were committed in the seal commit, before results", "page.tsx: two added lines (import + render), nothing removed", "package.json: additive script lines only"], cause: "NEW with Amendment H (all 51 pass at df337c5c): F (Amendment H's fixtures are outside #119's fixture list), G (Amendment H's guard lines, including the two added to check-trc1-acvr2g.ts itself, are not Amendment G lines; the seed-scan allow lines now include Amendment H's fixtures; the guarded files differ from #119's seal commit), P, K — the same six effects every earlier amendment check shows (trial: 45 passed, 6 failed); every result, seal, seed, journal and evaluation check of #119 still passes" },
  { check: "check:agent-runtime and check:virtual-silicon, v0, v0.1, v0.2, v0.4, v0.5, v0.7-v0.9, v1.1, v1.2, v1.2a, v1.3, v1.3a, v1.4", failing: [], cause: "no new failing check: their changed-file sets drop Amendment H's paths, edited files and guard edits, and the seed scans that carry allow lines allow Amendment H's fixtures (trial: all pass)" },
  { check: "check:virtual-silicon v0.3, v0.6, v1.0 and v1.1a", failing: ["v0.3: place-and-route and RTL simulation replay matches the companion", "v0.3: fresh seeds have no prior occurrence outside the V0.3 schedule", "v0.6: fresh seeds have no prior occurrence outside the V0.6 schedule", "v1.0: fresh seeds have no prior occurrence outside the V1.0 schedule (text scan)", "v1.0: no existing src/app/**/page.tsx route was deleted or renamed", "v1.0: no new route was added", "v1.1a: amendment seeds have no occurrence outside the amendment schedule (text scan)"], cause: "unchanged set already failing at df337c5c (and at #119's own post-run checks); Amendment H adds no new failing check (trial)" },
  { check: "check:trc1-acvr1 (TRC-1) and every other check script", failing: [], cause: "no effect expected (not edited); confirmed by the full suite run after the push" },
];
export const TRC1H_EXPECTED_EFFECTS_NOTE = "Expected effects are taken from trial runs before the seal and are re-verified by the full suite after the push; a difference is disclosed in the PR.";
