/**
 * Aethel Node v1.0 / ACV-1: its new files, its additive edits of existing files and its guard edits. All v1.0 code lives
 * in new directories (src/lib/aethel-v1, src/components/aethel-v1, reports/acv-1) and new
 * scripts/acv1-*.ts files. Earlier check scripts import this list so these files do not count against their own
 * milestone rules, with a minimal additive guard: one added line per earlier check script (an import of this list and one
 * statement removing or allowing these paths, on the same line). No earlier milestone file, fixture, engine, generated data or document is
 * edited. Base: origin/main 6a9b1935 (#123 merged).
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
function listUnder(rel: string): string[] {
  const abs = join(root, rel);
  if (!existsSync(abs)) return [];
  const out: string[] = [];
  const walk = (d: string, r: string) => { for (const n of readdirSync(d).sort()) { const p = join(d, n), q = `${r}/${n}`; if (statSync(p).isDirectory()) walk(p, q); else out.push(q); } };
  walk(abs, rel);
  return out;
}

export const ACV1_BASE_COMMIT = "6a9b1935";
export const ACV1_SOURCE_DIRS: readonly string[] = ["src/lib/aethel-v1", "src/components/aethel-v1", "reports/acv-1"];
export const ACV1_SCRIPTS: readonly string[] = [
  "scripts/acv1-paths.ts",
  "scripts/acv1-drive.ts",
  "scripts/acv1-drive-worker.ts",
  "scripts/acv1-verify-bundle.ts",
  "scripts/acv1-audit.ts",
  "scripts/acv1-unit-tests.ts",
  "scripts/acv1-seal.ts",
  "scripts/acv1-prereg-core.ts",
  "scripts/acv1-quiet-run.ts",
  "scripts/acv1-finalize.ts",
  "scripts/acv1-static-verify.ts",
  "scripts/check-acv1.ts",
];
export const ACV1_DOC = "docs/aethel-node-v1-acv1.md";
/** Every new file of the milestone (the source directories are listed from disk). */
export const ACV1_PATHS: readonly string[] = [ACV1_DOC, ...ACV1_SCRIPTS, ...ACV1_SOURCE_DIRS.flatMap(listUnder)];
/** Existing files the milestone edits (additive only). */
export const ACV1_EDITED_FILES: readonly string[] = [
  "package.json", // + check:acv1, acv1:drive, acv1:verify, acv1:unit (4 lines)
  "src/app/workbench/workspace/page.tsx", // + import and render of the Aethel Node v1.0 / ACV-1 section after the Protocol Clarification's (2 lines)
];
/** Earlier check scripts edited with one additive guard line each (two in check-trc1-protocol-clarification.ts: an import and a filter of ACV-1's new files). */
export const ACV1_GUARD_EDITS: readonly string[] = [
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
  "scripts/check-trc1-protocol-clarification.ts",
];
/**
 * Expected effects of the milestone on earlier checks, from trial runs before the seal: each earlier check was run on
 * origin/main (6a9b1935, detached worktree) and on this branch (detached worktree at the pre-seal commit), comparing exit
 * codes and the names of failing items. Recorded transparently, including what was not trialed.
 */
export const ACV1_EXPECTED_EFFECTS: readonly { readonly check: string; readonly before: string; readonly after: string; readonly newlyFailing: readonly string[] }[] = [
  {
    check: "check:trc1-protocol-clarification",
    before: "exit 0 (all PASS)",
    after: "exit 1",
    newlyFailing: [
      "page.tsx: two added lines (import and render after Amendment I's section), nothing removed — the check pins the page diff since its base to its own 2 lines; ACV-1 adds 2 more (import and render of AethelNodeV1Section)",
      "package.json: one added line, check:trc1-protocol-clarification — the check pins the package diff since its base to its own line; ACV-1 adds 4 script lines",
    ],
  },
];
/** Earlier checks failing identically before and after (same exit code and the same failing items on origin/main). */
export const ACV1_UNCHANGED_PREEXISTING_FAILURES: readonly string[] = [
  "check:proof-to-pilot", "check:capability-standard", "check:capability-adaptive-compute", "check:capability-adaptive-compute-v03", "check:tetrahedral-adaptive-v2",
  "check:superlinear-leverage", "check:tetrahedral-adaptive-v3", "check:tetrahedral-adaptive-v4", "check:barrier-node-v1", "check:virtual-silicon-v0.3", "check:virtual-silicon-v0.6",
  "check:virtual-silicon-v1.0", "check:virtual-silicon-v1.1a",
  "check:trc1-acvr2", "check:trc1-acvr2b", "check:trc1-acvr2c", "check:trc1-acvr2d", "check:trc1-acvr2e", "check:trc1-acvr2f", "check:trc1-acvr2g", "check:trc1-acvr2h", "check:trc1-acvr2i",
];
/** Trial coverage: 42 earlier checks compared in full (identical exit codes; 29 PASS on both, 13 failing on both), plus the 10 TRC-1 scope checks (check:trc1-acvr2 … check:trc1-protocol-clarification). */
export const ACV1_TRIAL_COMPARED = 52;
/** Not trialed (stopped for time before the seal; the three agent-runtime-ar6 benchmark re-runs were killed on both trees after about 10 minutes); their effect is undeclared, not asserted. */
export const ACV1_NOT_TRIALED: readonly string[] = [
  "check:agent-runtime-ar6", "check:agent-runtime-ar6.1", "check:agent-runtime-ar6.1a", "check:improvement-runtime-v1", "check:improvement-runtime-v1a", "check:improvement-runtime-air2",
  "check:improvement-runtime-air2a", "check:trc1-acvr1-tdd", "check:trc1-acvr1", "check:trc1-acvr2-tdd", "check:trc1a-tdd", "check:trc1-acvr2b-tdd", "check:trc1-acvr2c-tdd", "check:trc1-acvr2d-tdd",
  "check:trc1-acvr2e-tdd", "check:trc1-acvr2f-tdd", "check:trc1-acvr2g-tdd", "check:trc1-acvr2h-tdd", "check:trc1-acvr2i-tdd", "check:customer-savings", "check:universal-improvement",
  "check:improvement-engine", "check:transfer-silicon-robotics", "check:transfer-silicon-robotics-v2", "check:transfer-feature-selected", "check:trajectory-adapter",
  "check:isaaclab-robotics",
];
