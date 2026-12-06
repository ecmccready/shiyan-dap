/**
 * AR-2 replay helpers shared by npm run agent-runtime:ar2 and npm run check:agent-runtime-ar2.
 *  - sealedState: compares the sealed AR-2 engine files at HEAD with their versions at the seal commit; every difference
 *    must be a declared amendment whose emitted JavaScript is identical to the sealed file's.
 *  - replaySealedTree: extracts the exact tree of the seal commit (git archive) into a temporary directory, links the
 *    installed node_modules, runs that commit's npm run agent-runtime:ar2, and returns the fixture it writes.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";
import { AMENDMENTS_AR2, AR2_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/amendment-ar2";
import { AR2_FIXTURE_PATH, SEALED_FILES_AR2 } from "../src/lib/capability/engine/agent-runtime/demo-ar2";
import { sha256Text } from "../src/lib/capability/engine/hash";

const git = (root: string, ...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const emitted = (text: string) => ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;

export type SealedFileState = { file: string; sealSha256: string; headSha256: string; identical: boolean; amendments: string[]; amendedTextMatches: boolean; emittedIdentical: boolean };

export function sealedState(root: string): { files: SealedFileState[]; ok: boolean; amended: boolean } {
  const files = SEALED_FILES_AR2.map((file) => {
    const sealed = git(root, "show", `${AR2_SEAL_COMMIT}:${file}`);
    const head = readFileSync(join(root, file), "utf8");
    const declared = AMENDMENTS_AR2.filter((item) => item.file === file);
    let expected = sealed;
    for (const item of declared) {
      if (expected.split(item.before).length !== 2) return { file, sealSha256: sha256Text(sealed), headSha256: sha256Text(head), identical: false, amendments: declared.map((a) => a.id), amendedTextMatches: false, emittedIdentical: false };
      expected = expected.replace(item.before, item.after);
    }
    return { file, sealSha256: sha256Text(sealed), headSha256: sha256Text(head), identical: sealed === head, amendments: declared.map((item) => item.id), amendedTextMatches: head === expected, emittedIdentical: emitted(sealed) === emitted(head) };
  });
  return { files, ok: files.every((item) => item.amendedTextMatches && item.emittedIdentical), amended: files.some((item) => !item.identical) };
}

export function replaySealedTree(root: string): string {
  const dir = mkdtempSync(join(tmpdir(), "ar2-sealed-"));
  try {
    const archive = execFileSync("git", ["archive", "--format=tar", AR2_SEAL_COMMIT], { cwd: root, maxBuffer: 1 << 30 });
    execFileSync("tar", ["-x", "-C", dir], { input: archive });
    symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
    execFileSync("npm", ["run", "-s", "agent-runtime:ar2"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
    return readFileSync(join(dir, AR2_FIXTURE_PATH), "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
