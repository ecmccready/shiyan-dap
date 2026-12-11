/**
 * Runs one ACV-2.5 drive on a quiet box: pauses the listed process groups (SIGSTOP), runs the drive, and always resumes
 * them (SIGCONT), recording pids, process-group membership, load average and Pacific times in <dir>/quiet-box.json for
 * disclosure. Usage: acv25-quiet-run.ts --mode heldout|smoke --dir <dir> --pgids 1,2,3
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson } from "../src/lib/aethel-v1/sha256";

const root = join(import.meta.dirname, "..");
const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : ""; };
const mode = arg("mode"), dir = arg("dir");
const pgids = arg("pgids").split(",").filter(Boolean).map(Number);
if (!dir || !mode || pgids.some((p) => !Number.isInteger(p) || p <= 1)) throw new Error("--mode, --dir and --pgids required");
const pt = () => new Date().toLocaleString("sv-SE", { timeZone: "America/Los_Angeles" }) + " PST";
const load = () => readFileSync("/proc/loadavg", "utf8").trim();
const members = (pg: number) => execFileSync("ps", ["-eo", "pid=,pgid="], { encoding: "utf8" }).split("\n").map((l) => l.trim().split(/\s+/).map(Number)).filter(([, g]) => g === pg).map(([p]) => p);

mkdirSync(dir, { recursive: true });
const groups = pgids.map((pg) => ({ pgid: pg, pids: members(pg) }));
const record: Record<string, unknown> = { mode, pgids, groups, loadBefore: load() };
const paused: number[] = [];
try {
  for (const g of groups) { if (g.pids.length) { process.kill(-g.pgid, "SIGSTOP"); paused.push(g.pgid); } }
  record.pausedAtPt = pt();
  record.pausedGroups = paused;
  const settle = Date.now(); while (Date.now() - settle < 3000) { /* let paused work drain from the run queue */ }
  record.loadAtDriveStart = load();
  record.driveStartPt = pt();
  const r = spawnSync("npx", ["--yes", "tsx@4", "--tsconfig", "./tsconfig.json", "scripts/acv25-drive.ts", "--mode", mode, "--dir", dir], { cwd: root, stdio: "inherit" });
  record.driveEndPt = pt();
  record.driveExit = r.status;
  record.loadAtDriveEnd = load();
} finally {
  for (const pg of paused) { try { process.kill(-pg, "SIGCONT"); } catch { /* group exited */ } }
  record.resumedAtPt = pt();
  writeFileSync(join(dir, "quiet-box.json"), canonicalJson(record));
  console.log(canonicalJson(record));
}
