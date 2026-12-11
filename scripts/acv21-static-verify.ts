/**
 * ACV-2.1 P4 static verification on the committed tree: tsc --noEmit error count, eslint errors on every new and touched
 * file, next build exit status, and the unit tests. Refuses to run on a dirty tree (outside reports/acv-2-1) so the result
 * names the exact commit it verified. Writes reports/acv-2-1/static.json.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson } from "../src/lib/aethel-v1/sha256";
import { ACV21_EDITED_FILES, ACV21_GUARD_EDITS, ACV21_PATHS } from "./acv21-paths";

const root = join(import.meta.dirname, "..");
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();
const dirty = git("status", "--porcelain").split("\n").filter(Boolean).filter((l) => !l.slice(3).startsWith("reports/acv-2-1/") && l.slice(3) !== "tsconfig.tsbuildinfo");
if (dirty.length) throw new Error(`tree not clean: ${dirty.join("; ")}`);
const treeCommit = git("rev-parse", "HEAD");
const run = (cmd: string, args: string[]) => spawnSync(cmd, args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });

// tsc runs on the source tree: earlier build output (.next, rebuildable) is removed first so stale generated route types
// do not count; next build below regenerates it.
rmSync(join(root, ".next"), { recursive: true, force: true });
const tsc = run("npx", ["tsc", "--noEmit", "-p", "."]);
const tscErrors = ((tsc.stdout ?? "") + (tsc.stderr ?? "")).split("\n").filter((l) => /error TS\d+/.test(l)).length;
const lintFiles = [...new Set([...ACV21_PATHS, ...ACV21_EDITED_FILES, ...ACV21_GUARD_EDITS])].filter((f) => /\.(ts|tsx)$/.test(f) && existsSync(join(root, f)));
const lint = run("npx", ["eslint", "--format", "json", ...lintFiles]);
let eslintErrors = -1;
try { eslintErrors = (JSON.parse(lint.stdout) as { errorCount: number }[]).reduce((s, f) => s + f.errorCount, 0); } catch { eslintErrors = -1; }
const build = run("npm", ["run", "build"]);
const unit = run("npx", ["--yes", "tsx@4", "--tsconfig", "./tsconfig.json", "scripts/acv21-unit-tests.ts"]);
const m = (unit.stdout ?? "").match(/acv21 unit tests: (\d+) passed, (\d+) failed/);
const out = { tscErrors, eslintErrors, eslintFiles: lintFiles.length, nextBuildExit: build.status ?? -1, unitPassed: m ? Number(m[1]) : 0, unitFailed: m ? Number(m[2]) : -1, treeCommit, verifiedAtPt: new Date().toLocaleString("sv-SE", { timeZone: "America/Los_Angeles" }) + " PST" };
writeFileSync(join(root, "reports/acv-2-1/static.json"), canonicalJson(out));
run("git", ["checkout", "--", "tsconfig.tsbuildinfo"]);
console.log(canonicalJson(out));
if (build.status !== 0) console.log((build.stdout ?? "").slice(-4000), (build.stderr ?? "").slice(-4000));
