/**
 * ACV-1 boundary and history audit (separate process). H2: the standing hardware-boundary labels are carried, energy
 * figures are labelled proxies, no fabricated non-CPU timing exists in the drive record, no unsupported hardware claim
 * and no forbidden wording appears in the v1.0 files or the bundle summary. H3: no historical file is changed since the
 * base, guard edits are additive, #121's carried verdict and the TRC-1 original verdict are intact and the protocol
 * clarification hash recomputes. Writes audit.json and history.json into --dir (optional; prints otherwise).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { I_VIEW } from "../src/components/capability/trc1-acvr2i-data";
import { PROTOCOL_CORE, PROTOCOL_SHA256 } from "../src/lib/trc1-protocol-clarification/spec";
import { canonicalJson } from "../src/lib/aethel-v1/sha256";
import type { AuditResult, DriveResult, HistoryResult } from "../src/lib/aethel-v1/acv1-gate";
import { ACV1_BASE_COMMIT, ACV1_EDITED_FILES, ACV1_GUARD_EDITS, ACV1_PATHS } from "./acv1-paths";

const root = join(import.meta.dirname, "..");
const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : ""; };
const dir = arg("dir");
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });

// Patterns are assembled from fragments so this file does not match itself.
export const WORDING: readonly { readonly name: string; readonly re: RegExp }[] = [
  { name: "tier word", re: new RegExp("\\b" + "Lay" + "ers?\\b", "i") },
  { name: "medical-test word", re: new RegExp("diag" + "nos", "i") },
  { name: "loose type word", re: new RegExp("\\b" + "an" + "y\\b", "i") },
  { name: "PHI term", re: new RegExp("\\b(pat" + "ients?|S" + "SN|M" + "RN|medical rec" + "ord|date of bi" + "rth)\\b", "i") },
  { name: "care term", re: new RegExp("\\b(clin" + "ical|treat" + "ment|thera" + "py)\\b", "i") },
];
const HW = /\b(GPU|TPU|FPGA|ASIC|silicon|chip|4D-SCP|board)\b/i;
const CLAIM = /\b(faster|speed-?ups?|outperform\w*|savings?|advantage|lower power|watts?|joules?|efficien\w*)\b/i;
const NEG = /\b(no|not|never|zero|none|without|cannot|nothing|neither|nor|only)\b/i;

export function scanText(rel: string, text: string): { forbidden: string[]; claims: string[] } {
  const forbidden: string[] = [], claims: string[] = [];
  text.split("\n").forEach((line, i) => { for (const w of WORDING) if (w.re.test(line)) forbidden.push(`${rel}:${i + 1} ${w.name}`); });
  for (const s of text.split(/(?<=[.;!?])\s+|\n/)) if (HW.test(s) && CLAIM.test(s) && !NEG.test(s)) claims.push(`${rel}: ${s.trim().slice(0, 140)}`);
  return { forbidden, claims };
}

export function scannedFiles(): string[] {
  return ACV1_PATHS.filter((p) => existsSync(join(root, p)) && /\.(ts|tsx|md)$/.test(p));
}

export function runAudit(driveDir: string | null): AuditResult {
  const files = scannedFiles();
  const forbiddenHits: string[] = [], unsupportedClaims: string[] = [];
  let corpus = "";
  for (const rel of files) { const t = readFileSync(join(root, rel), "utf8"); corpus += t; const r = scanText(rel, t); forbiddenHits.push(...r.forbidden); unsupportedClaims.push(...r.claims); }
  let fabricatedTimings = 0;
  let bundleText = "";
  if (driveDir && existsSync(join(driveDir, "drive-result.json"))) {
    const d = JSON.parse(readFileSync(join(driveDir, "drive-result.json"), "utf8")) as DriveResult;
    fabricatedTimings = d.objectives.flatMap((o) => o.run.refusals).filter((r) => r.timingMs !== null).length
      + d.objectives.flatMap((o) => o.run.experiments).filter((e) => e.substrate !== "virtual-silicon" && e.executed).length
      + d.objectives.flatMap((o) => o.run.executions).filter((x) => x.substrateExecuted !== "cpu").length;
    bundleText = readFileSync(join(driveDir, "bundle", "sequence.json"), "utf8");
    const r = scanText("bundle/sequence.json", bundleText);
    forbiddenHits.push(...r.forbidden); unsupportedClaims.push(...r.claims);
  }
  const both = (s: string) => corpus.includes(s) && (bundleText === "" || bundleText.includes(s));
  return {
    requiredLabels: { "4D-SCP STUB": both("4D-SCP STUB"), "needs real board": both("needs real board"), "LOCKED (0 of 5)": both("LOCKED (0 of 5)"), "energy figures are proxies": both("energy figures are proxies") },
    forbiddenHits, fabricatedTimings, unsupportedClaims, filesScanned: files.length + (bundleText ? 1 : 0),
  };
}

export const HISTORY_PROTECTED: readonly RegExp[] = [/^src\/lib\/level4\//, /^hw\/scp4d\//, /misdiag/i, /^README/i, /^LICEN[SC]E/i, /^fixtures\//, /^db\//, /^src\/lib\/capability\//, /^src\/components\/capability\//, /^src\/lib\/trc1-protocol-clarification\//, /^docs\/(?!aethel-node-v1-acv1\.md$)/];

export function runHistory(): HistoryResult {
  const base = git("rev-parse", ACV1_BASE_COMMIT).trim();
  const changed = new Set([...git("diff", "--name-only", base).split("\n"), ...git("diff", "--name-only", base, "HEAD").split("\n")].filter(Boolean).filter((r) => r !== "tsconfig.tsbuildinfo"));
  const newPaths = new Set(ACV1_PATHS);
  const allowedEdits = new Set([...ACV1_EDITED_FILES, ...ACV1_GUARD_EDITS]);
  const protectedTouched: string[] = [];
  for (const rel of changed) {
    if (HISTORY_PROTECTED.some((re) => re.test(rel))) { protectedTouched.push(rel); continue; }
    if (newPaths.has(rel)) { if (spawnSync("git", ["cat-file", "-e", `${base}:${rel}`], { cwd: root }).status === 0) protectedTouched.push(`${rel} (existed at base)`); continue; }
    if (!allowedEdits.has(rel)) { protectedTouched.push(`${rel} (undeclared)`); continue; }
    const ns = git("diff", "--numstat", base, "--", rel).trim().split("\t");
    if (ns[1] !== "0") protectedTouched.push(`${rel} (lines removed)`);
  }
  const gates = Object.entries(I_VIEW.gates) as [string, string][];
  const met = gates.filter(([, s]) => s === "MET").length;
  const trc1 = JSON.parse(readFileSync(join(root, "fixtures/capability/trc1-acvr1.json"), "utf8")) as { evaluation: { verdict: string } };
  return {
    protectedTouched, trc1iVerdict: I_VIEW.verdict, trc1iCarried: `${met} of ${gates.length}`, trc1iNc2: String(I_VIEW.gates.NC2),
    protocolClarificationHashOk: sha256Text(stableJson(PROTOCOL_CORE)) === PROTOCOL_SHA256, trc1OriginalVerdict: trc1.evaluation.verdict, baseCommit: base,
  };
}

if (process.argv[1] && process.argv[1].endsWith("acv1-audit.ts")) {
  const audit = runAudit(dir || null);
  const history = runHistory();
  if (dir) { writeFileSync(join(dir, "audit.json"), canonicalJson(audit)); writeFileSync(join(dir, "history.json"), canonicalJson(history)); }
  console.log(`audit: ${audit.filesScanned} files, forbidden ${audit.forbiddenHits.length}, unsupported claims ${audit.unsupportedClaims.length}, fabricated timings ${audit.fabricatedTimings}, labels ${JSON.stringify(audit.requiredLabels)}`);
  for (const h of [...audit.forbiddenHits, ...audit.unsupportedClaims].slice(0, 40)) console.log(`  ${h}`);
  console.log(`history: protected touched ${history.protectedTouched.length} ${history.protectedTouched.slice(0, 10).join(", ")}; #121 ${history.trc1iVerdict} ${history.trc1iCarried} NC2 ${history.trc1iNc2}; PC hash ${history.protocolClarificationHashOk}; TRC-1 ${history.trc1OriginalVerdict}`);
}
