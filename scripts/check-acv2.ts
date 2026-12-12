/**
 * npm run check:acv2 — ACV-2 Autonomous Computational Advantage consistency and acceptance check. Verifies, from the
 * committed tree:
 *  1 the pre-registration recomputes to its recorded SHA-256 and the seal commit precedes every held-out result;
 *  2 no result-bearing file changed since the seal;
 *  3 the held-out drive ran once, on the sealed plan and sequence, under the recorded pre-registration;
 *  4 every bundle file matches its SHA-256 manifest;
 *  5 re-evaluating the 24 checks from the stored evidence reproduces reports/acv-2/verdict.json and the page data;
 *  6 the wording/boundary audit and the history audit (ACV-1 and TRC-1 untouched) still hold on the final tree;
 *  7 edits of existing files are exactly the declared additive lines.
 * Exits 1 on an inconsistency, and also unless the verdict is MET (all 24 PASS). Before the held-out drive it reports NOT
 * RUN and checks only what exists.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { canonicalJson, sha256Hex } from "../src/lib/aethel-v1/sha256";
import { buildSequence } from "../src/lib/acv2/fixtures";
import { HELDOUT_PLAN } from "../src/lib/acv2/protocol";
import { ACV2_BASE_COMMIT, ACV2_EDITED_FILES, ACV2_EXPECTED_ADDS, ACV2_GUARD_EDITS, ACV2_LINE } from "./acv2-paths";
import { implementationDrift, PREREG_JSON, PREREG_TS, readSealed } from "./acv2-prereg-core";
import { runAudit, runHistory } from "./acv2-audit";
import { evaluateStored, HELDOUT_DIR, pageData, renderPageData } from "./acv2-finalize";
import { ACV21_ACV2_GUARD } from "./acv21-paths"; ACV21_ACV2_GUARD.addExpected(ACV2_EXPECTED_ADDS); // ACV21 guard: ACV-2.1 adds its own declared lines (checked by check:acv21)
import { ACV22_ACV2_GUARD } from "./acv22-paths"; ACV22_ACV2_GUARD.addExpected(ACV2_EXPECTED_ADDS); // ACV22 guard: ACV-2.2 adds its own declared lines (checked by check:acv22)
import { ACV23_ACV2_GUARD } from "./acv23-paths"; ACV23_ACV2_GUARD.addExpected(ACV2_EXPECTED_ADDS); // ACV23 guard: ACV-2.3 adds its own declared lines (checked by check:acv23)
import { ACV24_ACV2_GUARD } from "./acv24-paths"; ACV24_ACV2_GUARD.addExpected(ACV2_EXPECTED_ADDS); // ACV24 guard: ACV-2.4 adds its own declared lines (checked by check:acv24)
import { ACV25_ACV2_GUARD } from "./acv25-paths"; ACV25_ACV2_GUARD.addExpected(ACV2_EXPECTED_ADDS); // ACV25 guard: ACV-2.5 adds its own declared lines (checked by check:acv25)
import { ACV26_ACV2_GUARD } from "./acv26-paths"; ACV26_ACV2_GUARD.addExpected(ACV2_EXPECTED_ADDS); // ACV26 guard: ACV-2.6 adds its own declared lines (checked by check:acv26)
import { ACV27_ACV2_GUARD } from "./acv27-paths"; ACV27_ACV2_GUARD.addExpected(ACV2_EXPECTED_ADDS); // ACV27 guard: ACV-2.7 adds its own declared lines (checked by check:acv27)
import { AETHEL_EXEC_ACV_GUARD } from "./aethel-exec-paths"; AETHEL_EXEC_ACV_GUARD.addExpected(ACV2_EXPECTED_ADDS); // AETHEL_EXEC guard: aethel.exec/1 adds its own declared lines (checked by check:aethel-exec)

const root = join(import.meta.dirname, "..");
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }).trim();
const results: { name: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail: string) => { results.push({ name, ok, detail }); console.log(`${ok ? "ok  " : "FAIL"} ${name} — ${detail}`); };
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

// 7: declared edits of existing files.
const base = git("rev-parse", ACV2_BASE_COMMIT);
for (const f of ACV2_EDITED_FILES) {
  const [add, del] = git("diff", "--numstat", base, "--", f).split("\t");
  check(`edit ${f}`, Number(add) === ACV2_EXPECTED_ADDS[f] && del === "0", `+${add} −${del} (declared +${ACV2_EXPECTED_ADDS[f]})`);
}
const pkgAdded = git("diff", "-U0", base, "--", "package.json").split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
ACV21_ACV2_GUARD.dropLines(pkgAdded); // ACV21 guard: ACV-2.1 package.json lines are checked by check:acv21
ACV22_ACV2_GUARD.dropLines(pkgAdded); // ACV22 guard: ACV-2.2 package.json lines are checked by check:acv22
ACV23_ACV2_GUARD.dropLines(pkgAdded); // ACV23 guard: ACV-2.3 package.json lines are checked by check:acv23
ACV24_ACV2_GUARD.dropLines(pkgAdded); // ACV24 guard: ACV-2.4 package.json lines are checked by check:acv24
ACV25_ACV2_GUARD.dropLines(pkgAdded); // ACV25 guard: ACV-2.5 package.json lines are checked by check:acv25
ACV26_ACV2_GUARD.dropLines(pkgAdded); // ACV26 guard: ACV-2.6 package.json lines are checked by check:acv26
ACV27_ACV2_GUARD.dropLines(pkgAdded); // ACV27 guard: ACV-2.7 package.json lines are checked by check:acv27
AETHEL_EXEC_ACV_GUARD.dropLines(pkgAdded); // AETHEL_EXEC guard: aethel.exec/1 lines and paths are checked by check:aethel-exec
import { SCP4D_SHADOW_GUARD } from "./scp4d-shadow-paths"; SCP4D_SHADOW_GUARD.dropLines(pkgAdded); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
check("package.json lines", pkgAdded.length === 4 && pkgAdded.every((l) => /"(check:acv2|acv2:drive|acv2:verify|acv2:unit)"/.test(l)), pkgAdded.map((l) => (l.match(/"([^"]+)":/) ?? ["", "?"])[1]).join(", "));
const pageAdded = git("diff", "-U0", base, "--", "src/app/workbench/workspace/page.tsx").split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
ACV21_ACV2_GUARD.dropLines(pageAdded); // ACV21 guard: ACV-2.1 page lines are checked by check:acv21
ACV22_ACV2_GUARD.dropLines(pageAdded); // ACV22 guard: ACV-2.2 page lines are checked by check:acv22
ACV23_ACV2_GUARD.dropLines(pageAdded); // ACV23 guard: ACV-2.3 page lines are checked by check:acv23
ACV24_ACV2_GUARD.dropLines(pageAdded); // ACV24 guard: ACV-2.4 page lines are checked by check:acv24
ACV25_ACV2_GUARD.dropLines(pageAdded); // ACV25 guard: ACV-2.5 page lines are checked by check:acv25
ACV26_ACV2_GUARD.dropLines(pageAdded); // ACV26 guard: ACV-2.6 page lines are checked by check:acv26
ACV27_ACV2_GUARD.dropLines(pageAdded); // ACV27 guard: ACV-2.7 page lines are checked by check:acv27
AETHEL_EXEC_ACV_GUARD.dropLines(pageAdded); // AETHEL_EXEC guard: aethel.exec/1 lines and paths are checked by check:aethel-exec
SCP4D_SHADOW_GUARD.dropLines(pageAdded); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
check("page lines", pageAdded.length === 2 && pageAdded.every((l) => l.includes("Acv2Section")), "import and render of Acv2Section only");
for (const f of ACV2_GUARD_EDITS) {
  const lines = git("diff", "-U0", base, "--", f).split("\n").filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
  ACV21_ACV2_GUARD.dropLines(lines); // ACV21 guard: ACV-2.1 guard lines are checked by check:acv21
  ACV22_ACV2_GUARD.dropLines(lines); // ACV22 guard: ACV-2.2 guard lines are checked by check:acv22
  ACV23_ACV2_GUARD.dropLines(lines); // ACV23 guard: ACV-2.3 guard lines are checked by check:acv23
  ACV24_ACV2_GUARD.dropLines(lines); // ACV24 guard: ACV-2.4 guard lines are checked by check:acv24
  ACV25_ACV2_GUARD.dropLines(lines); // ACV25 guard: ACV-2.5 guard lines are checked by check:acv25
  ACV26_ACV2_GUARD.dropLines(lines); // ACV26 guard: ACV-2.6 guard lines are checked by check:acv26
  ACV27_ACV2_GUARD.dropLines(lines); // ACV27 guard: ACV-2.7 guard lines are checked by check:acv27
  AETHEL_EXEC_ACV_GUARD.dropLines(lines); // AETHEL_EXEC guard: aethel.exec/1 lines and paths are checked by check:aethel-exec
  SCP4D_SHADOW_GUARD.dropLines(lines); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
  const max = f === "scripts/check-acv1.ts" ? 5 : 1;
  check(`guard ${f}`, lines.length >= 1 && lines.length <= max && lines.every((l) => l.startsWith("+") && ACV2_LINE.test(l)), `${lines.length} added lines (max ${max}), all ACV2 guard lines`);
}
// 6: audits on the final tree.
const audit = runAudit(existsSync(join(root, HELDOUT_DIR, "drive-result.json")) ? join(root, HELDOUT_DIR) : null);
check("wording and boundary audit", audit.forbiddenHits.length === 0 && audit.unsupportedClaims.length === 0 && audit.fabricatedTimings === 0 && Object.values(audit.requiredLabels).every(Boolean) && audit.engineFamilyLiterals.length === 0 && audit.configFamilyMentions.length === 0, `${audit.filesScanned} files; forbidden ${audit.forbiddenHits.length}; unsupported claims ${audit.unsupportedClaims.length}; fabricated timings ${audit.fabricatedTimings}; engine family literals ${audit.engineFamilyLiterals.length}; ${[...audit.forbiddenHits, ...audit.unsupportedClaims].slice(0, 5).join(" | ")}`);
const history = runHistory();
ACV21_ACV2_GUARD.dropPaths(history.protectedTouched as string[]); // ACV21 guard: ACV-2.1 paths are audited by check:acv21
ACV22_ACV2_GUARD.dropPaths(history.protectedTouched as string[]); // ACV22 guard: ACV-2.2 paths are audited by check:acv22
ACV23_ACV2_GUARD.dropPaths(history.protectedTouched as string[]); // ACV23 guard: ACV-2.3 paths are audited by check:acv23
ACV24_ACV2_GUARD.dropPaths(history.protectedTouched as string[]); // ACV24 guard: ACV-2.4 paths are audited by check:acv24
ACV25_ACV2_GUARD.dropPaths(history.protectedTouched as string[]); // ACV25 guard: ACV-2.5 paths are audited by check:acv25
ACV26_ACV2_GUARD.dropPaths(history.protectedTouched as string[]); // ACV26 guard: ACV-2.6 paths are audited by check:acv26
ACV27_ACV2_GUARD.dropPaths(history.protectedTouched as string[]); // ACV27 guard: ACV-2.7 paths are audited by check:acv27
AETHEL_EXEC_ACV_GUARD.dropPaths(history.protectedTouched as string[]); // AETHEL_EXEC guard: aethel.exec/1 lines and paths are checked by check:aethel-exec
SCP4D_SHADOW_GUARD.dropPaths(history.protectedTouched as string[]); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
check("history audit", history.protectedTouched.length === 0 && history.trc1iVerdict === "NOT MET" && history.protocolClarificationHashOk && history.trc1OriginalVerdict === "NOT MET" && history.acv1Verdict === "MET" && history.acv1Passed === 20 && history.acv1PreregOk, `protected touched ${history.protectedTouched.length} ${history.protectedTouched.slice(0, 5).join(", ")}; ACV-1 ${history.acv1Verdict} ${history.acv1Passed}/20 seal ${history.acv1PreregOk}; #121 ${history.trc1iVerdict} (${history.trc1iCarried}); PC hash ${history.protocolClarificationHashOk}`);

let verdict = "NOT RUN";
if (!existsSync(join(root, PREREG_JSON))) {
  check("seal", true, "not sealed yet (pre-seal tree)");
} else {
  const sealed = readSealed();
  check("prereg hash", sealed.sha256 === sealed.recordedSha256, `${sealed.sha256} (recorded ${sealed.recordedSha256})`);
  const sealCommits = git("log", "--format=%H", "--diff-filter=A", "--", PREREG_JSON).split("\n").filter(Boolean);
  const sealCommit = sealCommits[sealCommits.length - 1] ?? "";
  check("seal commit", sealCommits.length === 1 && git("diff-tree", "--no-commit-id", "--name-only", "-r", sealCommit).split("\n").sort().join(",") === [PREREG_JSON, PREREG_TS].sort().join(","), `${sealCommit} adds only the preregistration (${PREREG_JSON}, ${PREREG_TS})`);
  check("prereg unchanged since seal", git("log", "--format=%H", "--", PREREG_JSON, PREREG_TS).split("\n").filter(Boolean).length === 1, "one commit touches the preregistration");
  const drift = implementationDrift(sealed.core);
  check("implementation unchanged since seal", drift.length === 0, drift.length ? drift.join(", ") : `${Object.keys(sealed.core.implementationSha256).length} result-bearing files match`);
  check("held-out sequence", sealed.core.heldoutSequenceSha256 === sha256Hex(canonicalJson(buildSequence(HELDOUT_PLAN))), sealed.core.heldoutSequenceSha256);
  if (existsSync(join(root, HELDOUT_DIR, "drive-result.json"))) {
    const resultCommits = git("log", "--format=%H", "--diff-filter=A", "--", `${HELDOUT_DIR}/drive-result.json`).split("\n").filter(Boolean);
    const committedOk = resultCommits.length === 1 && git("merge-base", "--is-ancestor", sealCommit, resultCommits[0]) === "" && resultCommits[0] !== sealCommit;
    check("seal precedes results", committedOk, `results added in ${resultCommits[0] ?? "(uncommitted)"}, after seal ${sealCommit.slice(0, 12)}`);
    const { gate, drive } = evaluateStored();
    check("drive under the seal", drive.mode === "heldout" && drive.preregSha256 === sealed.sha256 && drive.sequenceSha256 === sealed.core.heldoutSequenceSha256 && canonicalJson(drive.plan) === canonicalJson(sealed.core.heldoutPlan), `mode ${drive.mode}, prereg ${drive.preregSha256.slice(0, 16)}…, ${drive.objectives.length} objectives`);
    const sealedAt = Date.parse(sealed.core.sealedAtUtc), started = Date.parse(drive.phases[0].startedAtIso);
    check("seal time precedes the drive", sealedAt < started, `sealed ${sealed.core.sealedAtUtc}, drive started ${drive.phases[0].startedAtIso}`);
    const b = join(root, HELDOUT_DIR, "bundle");
    const manifest = JSON.parse(readFileSync(join(b, "manifest.json"), "utf8")) as { files: Record<string, string>; bundleSha256: string };
    const files: Record<string, string> = {};
    const walk = (d: string) => { for (const n of readdirSync(d).sort()) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n !== "manifest.json") files[relative(b, p)] = sha256Hex(readFileSync(p, "utf8")); } };
    walk(b);
    const bad = Object.keys({ ...files, ...manifest.files }).filter((k) => files[k] !== manifest.files[k]);
    check("bundle manifest", bad.length === 0 && sha256Hex(canonicalJson(files)) === manifest.bundleSha256, `${Object.keys(files).length} files, ${bad.length} mismatches`);
    const stored = existsSync(join(root, "reports/acv-2/verdict.json")) ? (JSON.parse(read("reports/acv-2/verdict.json")) as typeof gate & { sealCommit: string }) : null;
    check("verdict reproduces", stored !== null && canonicalJson(stored.checks) === canonicalJson(gate.checks) && stored.verdict === gate.verdict && stored.sealCommit === sealCommit, `${gate.passed} PASS, ${gate.failed} FAIL, ${gate.pending} PENDING → ${gate.verdict}`);
    const disclosures = existsSync(join(root, "reports/acv-2/disclosures.json")) ? (JSON.parse(read("reports/acv-2/disclosures.json")) as string[]) : [];
    check("page data reproduces", read("src/components/acv2/acv2-data.ts") === renderPageData(pageData(gate, drive, sealCommit, disclosures)), "src/components/acv2/acv2-data.ts");
    for (const c of gate.checks) console.log(`     ${c.status.padEnd(7)} ${c.id} ${c.metric}`);
    verdict = gate.verdict;
  } else check("held-out drive", true, "not run yet");
}
const failed = results.filter((r) => !r.ok).length;
console.log(`check:acv2 — ${results.length - failed}/${results.length} consistency checks ok; ACV-2 verdict ${verdict}`);
if (failed > 0 || verdict !== "MET") process.exitCode = 1;
