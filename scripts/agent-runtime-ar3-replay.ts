/**
 * AR-3 replay helper for npm run check:agent-runtime-ar3: extracts the exact tree of the AR-3 seal commit (git archive)
 * into a temporary directory, links the installed node_modules, runs that commit's npm run agent-runtime:ar3, and returns
 * the fixture it writes.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AR3_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/commits-ar3";
import { AR3_FIXTURE_PATH } from "../src/lib/capability/engine/agent-runtime/demo-ar3";

export function replaySealedTreeAR3(root: string): string {
  const dir = mkdtempSync(join(tmpdir(), "ar3-sealed-"));
  try {
    const archive = execFileSync("git", ["archive", "--format=tar", AR3_SEAL_COMMIT], { cwd: root, maxBuffer: 1 << 30 });
    execFileSync("tar", ["-x", "-C", dir], { input: archive });
    symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
    execFileSync("npm", ["run", "-s", "agent-runtime:ar3"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
    return readFileSync(join(dir, AR3_FIXTURE_PATH), "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
