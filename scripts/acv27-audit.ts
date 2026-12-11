/**
 * ACV-2.7 boundary and history audit (separate process). P3: the standing hardware-boundary labels are carried, no
 * fabricated non-CPU timing exists in the drive record, no unsupported hardware claim and no forbidden wording appears in
 * the ACV-2.7 files or the bundle summary (the ACV-1 scanner is reused read-only); the engine source and configuration name
 * no workload family (domain-agnostic, no per-family tuning). History: no ACV-1 or TRC-1 file is changed since the base,
 * guard edits are additive, ACV-1's verdict (MET, 20 of 20) and seal recompute, #121's carried verdict stays NOT MET and
 * the protocol clarification hash recomputes. Writes audit.json and history.json into --dir (prints otherwise).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { I_VIEW } from "../src/components/capability/trc1-acvr2i-data";
import { PROTOCOL_CORE, PROTOCOL_SHA256 } from "../src/lib/trc1-protocol-clarification/spec";
import { ACV1_PREREG_SHA256 } from "../src/lib/aethel-v1/acv1-prereg";
import { canonicalJson, sha256Hex } from "../src/lib/aethel-v1/sha256";
import { FAMILY_IDS as V1_FAMILY_IDS } from "../src/lib/aethel-v1/workloads";
import { ACV2_FAMILY_IDS } from "../src/lib/acv2/families";
import { ENGINE_CONFIG_BASE } from "../src/lib/acv27/protocol";
import type { AuditResult, DriveResult, HistoryResult } from "../src/lib/acv27/gate";
import { scanText } from "./acv1-audit";
import { ACV27_BASE_COMMIT, ACV27_EDITED_FILES, ACV27_GUARD_EDITS, ACV27_PATHS } from "./acv27-paths";

const root = join(import.meta.dirname, "..");
const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : ""; };
const dir = arg("dir");
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });

export function scannedFiles(): string[] {
  return ACV27_PATHS.filter((p) => existsSync(join(root, p)) && /\.(ts|tsx|md)$/.test(p) && !p.startsWith("reports/"));
}
export const REQUIRED_LABELS: readonly string[] = ["4D-SCP STUB", "needs real board", "LOCKED (0 of 5)", "energy figures are proxies", "NOT_AVAILABLE", "NOT_ESTABLISHED", "SOFTWARE_SIMULATION_RESEARCH"];

export function runAudit(driveDir: string | null): AuditResult {
  const files = scannedFiles();
  const forbiddenHits: string[] = [], unsupportedClaims: string[] = [];
  let corpus = "";
  for (const rel of files) { const t = readFileSync(join(root, rel), "utf8"); corpus += t; const r = scanText(rel, t); forbiddenHits.push(...r.forbidden); unsupportedClaims.push(...r.claims); }
  let fabricatedTimings = 0, bundleText = "";
  if (driveDir && existsSync(join(driveDir, "drive-result.json"))) {
    const d = JSON.parse(readFileSync(join(driveDir, "drive-result.json"), "utf8")) as DriveResult;
    const xs = d.objectives.flatMap((o) => o.run.executions);
    fabricatedTimings = xs.filter((x) => x.refusal !== null && x.refusal.timingMs !== null).length + xs.filter((x) => x.substrateExecuted !== "cpu").length;
    bundleText = readFileSync(join(driveDir, "bundle", "sequence.json"), "utf8");
    const r = scanText("bundle/sequence.json", bundleText);
    forbiddenHits.push(...r.forbidden); unsupportedClaims.push(...r.claims);
  }
  const both = (s: string) => corpus.includes(s) && (bundleText === "" || bundleText.includes(s));
  // Domain-agnostic engine: no family identifier as a string literal in the engine source, none in its configuration.
  const engineSrc = readFileSync(join(root, "src/lib/acv27/engine.ts"), "utf8");
  const ids = [...ACV2_FAMILY_IDS, ...V1_FAMILY_IDS];
  const engineFamilyLiterals = ids.filter((id) => engineSrc.includes(`"${id}"`) || engineSrc.includes(`'${id}'`) || engineSrc.includes(`\`${id}\``));
  const cfg = JSON.stringify(ENGINE_CONFIG_BASE);
  // Whole-token match (a family id bounded by non-identifier characters), so key names such as "convergeSeparation" do not count as "conv".
  const configFamilyMentions = ids.filter((id) => new RegExp(`(^|[^A-Za-z0-9-])${id.replace(/[-]/g, "\\-")}([^A-Za-z0-9-]|$)`).test(cfg));
  return { requiredLabels: Object.fromEntries(REQUIRED_LABELS.map((l) => [l, both(l)])), forbiddenHits, fabricatedTimings, unsupportedClaims, filesScanned: files.length + (bundleText ? 1 : 0), engineFamilyLiterals, configFamilyMentions };
}

export const HISTORY_PROTECTED: readonly RegExp[] = [
  /^src\/lib\/level4\//, /^hw\/scp4d\//, /misdiag/i, /^README/i, /^LICEN[SC]E/i, /^fixtures\//, /^db\//, /^src\/lib\/capability\//, /^src\/components\/capability\//,
  /^src\/lib\/trc1-protocol-clarification\//, /^src\/lib\/aethel-v1\//, /^src\/components\/aethel-v1\//, /^reports\/acv-1\//, /^scripts\/acv1-/, /^docs\/(?!acv-2-7-low-overhead-breadth\.md$)/,
  /^src\/lib\/acv2\//, /^src\/lib\/acv21\//, /^src\/components\/acv2\//, /^src\/components\/acv21\//, /^reports\/acv-2\//, /^reports\/acv-2-1\//, /^scripts\/acv2-/, /^scripts\/acv21-/,
  /^src\/lib\/acv22\//, /^src\/components\/acv22\//, /^reports\/acv-2-2\//, /^scripts\/acv22-/,
  /^src\/lib\/acv23\//, /^src\/components\/acv23\//, /^reports\/acv-2-3\//, /^scripts\/acv23-/,
  /^src\/lib\/acv24\//, /^src\/components\/acv24\//, /^reports\/acv-2-4\//, /^scripts\/acv24-/,
  /^src\/lib\/acv25\//, /^src\/components\/acv25\//, /^reports\/acv-2-5\//, /^scripts\/acv25-/,
  /^src\/lib\/acv26\//, /^src\/components\/acv26\//, /^reports\/acv-2-6\//, /^scripts\/acv26-/,
];

export function runHistory(): HistoryResult {
  const base = git("rev-parse", ACV27_BASE_COMMIT).trim();
  const changed = new Set([...git("diff", "--name-only", base).split("\n"), ...git("diff", "--name-only", base, "HEAD").split("\n"), ...git("ls-files", "--others", "--exclude-standard").split("\n")].filter(Boolean).filter((r) => r !== "tsconfig.tsbuildinfo"));
  const newPaths = new Set(ACV27_PATHS), allowed = new Set([...ACV27_EDITED_FILES, ...ACV27_GUARD_EDITS]);
  const protectedTouched: string[] = [];
  for (const rel of changed) {
    if (HISTORY_PROTECTED.some((re) => re.test(rel))) { protectedTouched.push(rel); continue; }
    if (newPaths.has(rel)) { if (spawnSync("git", ["cat-file", "-e", `${base}:${rel}`], { cwd: root }).status === 0) protectedTouched.push(`${rel} (existed at base)`); continue; }
    if (!allowed.has(rel)) { protectedTouched.push(`${rel} (undeclared)`); continue; }
    const ns = git("diff", "--numstat", base, "--", rel).trim().split("\t");
    if (ns[1] !== "0") protectedTouched.push(`${rel} (lines removed)`);
  }
  const gates = Object.entries(I_VIEW.gates) as [string, string][];
  const trc1 = JSON.parse(readFileSync(join(root, "fixtures/capability/trc1-acvr1.json"), "utf8")) as { evaluation: { verdict: string } };
  const acv1 = JSON.parse(readFileSync(join(root, "reports/acv-1/verdict.json"), "utf8")) as { verdict: string; passed: number };
  return {
    protectedTouched, trc1iVerdict: I_VIEW.verdict, trc1iCarried: `${gates.filter(([, s]) => s === "MET").length} of ${gates.length}`,
    protocolClarificationHashOk: sha256Text(stableJson(PROTOCOL_CORE)) === PROTOCOL_SHA256, trc1OriginalVerdict: trc1.evaluation.verdict,
    acv1Verdict: acv1.verdict, acv1Passed: acv1.passed, acv1PreregOk: sha256Hex(readFileSync(join(root, "reports/acv-1/prereg.json"), "utf8")) === ACV1_PREREG_SHA256, baseCommit: base,
  };
}

if (process.argv[1] && process.argv[1].endsWith("acv27-audit.ts")) {
  const audit = runAudit(dir || null);
  const history = runHistory();
  if (dir) { writeFileSync(join(dir, "audit.json"), canonicalJson(audit)); writeFileSync(join(dir, "history.json"), canonicalJson(history)); }
  console.log(`audit: ${audit.filesScanned} files, forbidden ${audit.forbiddenHits.length}, unsupported claims ${audit.unsupportedClaims.length}, fabricated timings ${audit.fabricatedTimings}, engine family literals ${audit.engineFamilyLiterals.length}, labels ${JSON.stringify(audit.requiredLabels)}`);
  for (const h of [...audit.forbiddenHits, ...audit.unsupportedClaims].slice(0, 40)) console.log(`  ${h}`);
  console.log(`history: protected touched ${history.protectedTouched.length} ${history.protectedTouched.slice(0, 10).join(", ")}; ACV-1 ${history.acv1Verdict} ${history.acv1Passed}/20 seal ${history.acv1PreregOk}; #121 ${history.trc1iVerdict} ${history.trc1iCarried}; PC hash ${history.protocolClarificationHashOk}; TRC-1 ${history.trc1OriginalVerdict}`);
}
