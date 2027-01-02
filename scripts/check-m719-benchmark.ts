/**
 * CI receipt verification for M719 (pre-registered confirmatory replication of frozen M718 at e098dc81).
 * Verifies:
 *  - Pre-registration and both sealed replication receipts (canonical SHA-256)
 *  - Pre-registration names frozen M718 e098dc81, protocol 6444e9ff..., engine 3c89518e...
 *  - Frozen M718 import closure still byte-identical to e098dc81; engine and protocol SHAs
 *  - Receipts bind to the pre-registration SHA and the frozen commit; seeds are fresh 719xxxxx and distinct
 *  - Summary win counts recomputed from per-workload rows
 *  - Pre-registered verdict recomputed: primary = >=3/4 v2.1 N=100 under amortized billing on BOTH seeds
 *  - Commit order: pre-registration committed before seed 1 sealed; seed 1 sealed before seed 2 sealed
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";

const R = "src/lib/optimization-intelligence-plane/receipts/";
const PREREG = R + "m719-m718-replication-preregistration.json";
const SEED1 = R + "m719-m718-replication-seed1.json";
const SEED2 = R + "m719-m718-replication-seed2.json";
const FROZEN = "e098dc81db183b8d96813baf5e914867dd5f5064";
const PROTOCOL_SHA = "6444e9ff595e9faae73f1d00185579af9b04a775f8ea5679119015cf0746fca1";
const ENGINE_SHA = "3c89518ec4b1b8d0d33a1bb1577c970fc2040a634f80bfa69f60b908be4b27c9";

type Row = { v21Win100: boolean; fullBuildSensitivity: { v21Win100: boolean } };
type Receipt = Record<string, unknown> & { receiptSha256: string };

function verifyReceipt(rel: string): Receipt {
  const full = path.join(process.cwd(), rel);
  assert.ok(existsSync(full), "Missing receipt: " + rel);
  const raw = JSON.parse(readFileSync(full, "utf8")) as Receipt;
  const { receiptSha256, ...body } = raw;
  assert.equal(sha256Canonical(body), receiptSha256, "SHA-256 mismatch in " + rel);
  return raw;
}

function sha256File(rel: string): string {
  return createHash("sha256").update(readFileSync(path.join(process.cwd(), rel))).digest("hex");
}

function commitsTouching(rel: string): string[] {
  return execSync("git log --format=%H -- " + rel, { encoding: "utf8" }).trim().split("\n").filter(Boolean);
}

function isAncestor(a: string, b: string): boolean {
  try {
    execSync("git merge-base --is-ancestor " + a + " " + b, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const prereg = verifyReceipt(PREREG);
const frozen = prereg.frozenSystem as { freezeCommitSha: string; protocolSha256: string; engineSha256: string };
assert.equal(frozen.freezeCommitSha, FROZEN, "Pre-registration must name frozen M718 e098dc81");
assert.equal(frozen.protocolSha256, PROTOCOL_SHA, "Pre-registration protocol SHA mismatch");
assert.equal(frozen.engineSha256, ENGINE_SHA, "Pre-registration engine SHA mismatch");
console.log("PASS [m719 pre-registration SHA-256 verified]");

assert.equal(sha256File("src/lib/optimization-intelligence-plane/m711-engine.ts"), ENGINE_SHA, "m711-engine.ts changed");
const proto = verifyReceipt(R + "m718-protocol.json");
assert.equal(proto.receiptSha256, PROTOCOL_SHA, "Frozen M718 protocol changed");

// Frozen import closure of the M718 held-out runner
const seen = new Set<string>();
const resolve = (from: string, spec: string): string | null => {
  if (!spec.startsWith(".")) return null;
  const base = path.resolve(path.dirname(from), spec);
  for (const c of [base, base + ".ts", base + ".tsx", path.join(base, "index.ts")]) {
    if (existsSync(c)) return path.relative(process.cwd(), c);
  }
  return null;
};
const walk = (f: string): void => {
  if (seen.has(f)) return;
  seen.add(f);
  const text = readFileSync(path.join(process.cwd(), f), "utf8");
  for (const m of text.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
    const r = resolve(f, m[1]!);
    if (r) walk(r);
  }
};
walk("scripts/run-m718-heldout.ts");
for (const f of seen) {
  const a = execSync("git rev-parse " + FROZEN + ":" + f, { encoding: "utf8" }).trim();
  const b = execSync("git hash-object " + f, { encoding: "utf8" }).trim();
  assert.equal(b, a, "Frozen M718 file differs from e098dc81: " + f);
}
console.log("PASS [frozen M718 import closure byte-identical to e098dc81: " + seen.size + " files]");

const seeds: number[] = [];
const primaryWins: number[] = [];
const fullWins: number[] = [];
for (const [slot, rel] of [[1, SEED1], [2, SEED2]] as const) {
  if (!existsSync(path.join(process.cwd(), rel))) {
    console.log("NOTE [" + rel + " not present yet]");
    continue;
  }
  const rc = verifyReceipt(rel);
  assert.equal(rc.slot, slot, "Slot mismatch in " + rel);
  assert.equal(rc.preregistrationSha256, prereg.receiptSha256, "Receipt not bound to pre-registration: " + rel);
  assert.equal(rc.frozenSystemCommitSha, FROZEN, "Receipt frozen commit mismatch: " + rel);
  assert.equal(rc.protocolSha256, PROTOCOL_SHA, "Receipt protocol SHA mismatch: " + rel);
  const seed = rc.seed as number;
  assert.ok(Number.isInteger(seed) && seed >= 71900000 && seed <= 71999999, "Seed outside 719xxxxx: " + seed);
  assert.ok(!seeds.includes(seed), "Duplicate replication seed " + seed);
  seeds.push(seed);
  const rows = rc.results as Row[];
  const summary = rc.summary as { v21N100Wins: number; fullBuildSensitivity: { v21N100Wins: number } };
  const p = rows.filter((x) => x.v21Win100).length;
  const f = rows.filter((x) => x.fullBuildSensitivity.v21Win100).length;
  assert.equal(rows.length, 4, "Expected 4 workloads in " + rel);
  assert.equal(p, summary.v21N100Wins, "Primary win count mismatch in " + rel);
  assert.equal(f, summary.fullBuildSensitivity.v21N100Wins, "Full-build win count mismatch in " + rel);
  primaryWins.push(p);
  fullWins.push(f);
  console.log("PASS [" + rel + " seed=" + seed + " primary=" + p + "/4 full-build=" + f + "/4]");
}

if (existsSync(path.join(process.cwd(), SEED2))) {
  assert.ok(existsSync(path.join(process.cwd(), SEED1)), "Seed 2 sealed without seed 1");
  const preregCommits = commitsTouching(PREREG);
  const s1Commits = commitsTouching(SEED1);
  const s2Commits = commitsTouching(SEED2);
  const preregFirst = preregCommits[preregCommits.length - 1]!;
  const s1First = s1Commits[s1Commits.length - 1]!;
  const s2First = s2Commits[s2Commits.length - 1]!;
  assert.notEqual(preregFirst, s1First, "Pre-registration must be committed before seed 1 is sealed");
  assert.ok(isAncestor(preregFirst, s1First), "Pre-registration commit must precede seed 1 seal");
  assert.notEqual(s1First, s2First, "Seed 1 must be sealed in a separate commit before seed 2");
  assert.ok(isAncestor(s1First, s2First), "Seed 1 seal must precede seed 2 seal");
  const primaryPass = primaryWins.length === 2 && primaryWins.every((w) => w >= 3);
  const secondaryPass = fullWins.length === 2 && fullWins.every((w) => w >= 3);
  console.log("M719 PRE-REGISTERED PRIMARY VERDICT (>=3/4 amortized on both seeds): " + (primaryPass ? "PASS" : "FAIL") + " [" + primaryWins.join("/4, ") + "/4]");
  console.log("M719 SECONDARY full-build verdict (>=3/4 on both seeds): " + (secondaryPass ? "PASS" : "FAIL") + " [" + fullWins.join("/4, ") + "/4]");
}
console.log("M719 BENCHMARK CHECK: ALL PASSED");
