/**
 * AR-4 replay helper for npm run check:agent-runtime-ar4: extracts the exact tree of the AR-4 seal commit (git archive)
 * into a temporary directory, links the installed node_modules, runs that commit's npm run agent-runtime:ar4, and returns
 * the fixture it writes.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AR4_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/commits-ar4";
import { AR4_FIXTURE_PATH } from "../src/lib/capability/engine/agent-runtime/demo-ar4";

export function replaySealedTreeAR4(root: string): string {
  const dir = mkdtempSync(join(tmpdir(), "ar4-sealed-"));
  try {
    const archive = execFileSync("git", ["archive", "--format=tar", AR4_SEAL_COMMIT], { cwd: root, maxBuffer: 1 << 30 });
    execFileSync("tar", ["-x", "-C", dir], { input: archive });
    symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
    execFileSync("npm", ["run", "-s", "agent-runtime:ar4"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
    return readFileSync(join(dir, AR4_FIXTURE_PATH), "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
