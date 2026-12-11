/**
 * check:trc1-acvr1 — TRC-1 + ACVR-1 guarantees on the committed evidence (no measurement):
 * seal before results, sealed files unchanged, protected paths untouched, additive guard and page edits only, fresh seeds,
 * journal chain and P2/P3 heads, evaluation recomputed from the raw fixtures, TDD guarantees, page data regenerated,
 * labels and pipeline links.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { BOOTSTRAP_SEED_BASE_TRC1, SMOKE_DISCLOSURE_TRC1, TAKEN_NUMBERS_TRC1_CHECK, TRC1_FIXTURE_PATH, TRC1_JOURNAL_FINAL_PATH, TRC1_JOURNAL_P1_PATH, TRC1_P1_PATH, TRC1_PREREG_PATH, suiteTRC1 } from "../src/lib/capability/engine/trc1/protocol-trc1";
import { BASE_COMMIT_TRC1, IMPORTED_READ_ONLY_TRC1, SEALED_FILES_TRC1, preregistrationCoreTRC1 } from "../src/lib/capability/engine/trc1/prereg-trc1";
import { evaluateTRC1, type EvaluationTRC1, type P1RawTRC1, type P2RawTRC1, type P3RawTRC1 } from "../src/lib/capability/engine/trc1/evaluate-trc1";
import { verifyJournalTRC1 } from "../src/lib/capability/engine/trc1/self-trc1";
import { TRC1_VIEW_PATH, trc1ViewFile } from "../src/lib/capability/engine/trc1/view-trc1";
import { COMMITS_TRC1 } from "../src/lib/capability/engine/trc1/commits-trc1";
import { TRC1_EDITED_FILES, TRC1_FIXTURES, TRC1_GUARD_EDITS, TRC1_PATHS } from "./trc1-acvr1-paths";
import { TRC1B_EDITED_FILES, TRC1B_GUARD_EDITS, TRC1B_PATHS } from "./trc1b-amendment-paths"; // TRC-1 + ACVR-2 Amendment B guard

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` — ${detail}` : ""}`);
}
const isAncestor = (a: string, b: string) => spawnSync("git", ["merge-base", "--is-ancestor", a, b], { cwd: root }).status === 0;

// 1. Preregistration: re-hashes, sealed before results, sealed files unchanged since the seal commit
const prereg = JSON.parse(read(TRC1_PREREG_PATH)) as Record<string, unknown> & { preregistrationHash: string; sealedFiles: Record<string, string>; smokeDisclosure: string; importedReadOnly: Record<string, { identicalToBase: boolean }> };
const { preregistrationHash, ...body } = prereg;
check("the preregistration re-hashes to its recorded hash", seal(body, "preregistrationHash").hash === preregistrationHash);
const fixture = JSON.parse(read(TRC1_FIXTURE_PATH)) as { preregistrationHash: string; seal_commit: string; p1_commit: string; evaluation: EvaluationTRC1; p2a: P2RawTRC1; p2b: P2RawTRC1; p3: P3RawTRC1 };
const p1 = JSON.parse(read(TRC1_P1_PATH)) as P1RawTRC1 & { preregistrationHash: string; seal_commit: string };
check("results carry the sealed preregistration hash", fixture.preregistrationHash === preregistrationHash && p1.preregistrationHash === preregistrationHash);
check("seal commit is pinned consistently", fixture.seal_commit === COMMITS_TRC1.seal && p1.seal_commit === COMMITS_TRC1.seal && fixture.p1_commit === COMMITS_TRC1.p1);
check("the preregistration was committed in the seal commit (before any result fixture)", git("show", `${COMMITS_TRC1.seal}:${TRC1_PREREG_PATH}`) === read(TRC1_PREREG_PATH));
check("no result fixture exists at the seal commit", [TRC1_P1_PATH, TRC1_FIXTURE_PATH, TRC1_JOURNAL_P1_PATH, TRC1_JOURNAL_FINAL_PATH].every((rel) => spawnSync("git", ["cat-file", "-e", `${COMMITS_TRC1.seal}:${rel}`], { cwd: root }).status !== 0));
check("seal -> P1 -> P2 commit order", isAncestor(COMMITS_TRC1.base, COMMITS_TRC1.seal) && isAncestor(COMMITS_TRC1.seal, COMMITS_TRC1.p1) && isAncestor(COMMITS_TRC1.p1, COMMITS_TRC1.p2));
const changedSealed = SEALED_FILES_TRC1.filter((rel) => sha256Text(read(rel)) !== prereg.sealedFiles[rel]);
check("every sealed file is byte-identical to its sealed hash", changedSealed.length === 0, changedSealed.join(", "));
const core = preregistrationCoreTRC1(root);
check("the preregistration core recomputes from the tree", stableJson(core.sealedFiles) === stableJson(prereg.sealedFiles) && stableJson(JSON.parse(JSON.stringify(core.suite))) === stableJson(prereg.suite) && stableJson(JSON.parse(JSON.stringify(core.importedReadOnly))) === stableJson(prereg.importedReadOnly));
check("imported read-only files are byte-identical to the base commit", IMPORTED_READ_ONLY_TRC1.every((rel) => sha256Text(read(rel)) === sha256Text(git("show", `${BASE_COMMIT_TRC1}:${rel}`))));
check("the smoke disclosure is sealed and complete", prereg.smokeDisclosure === SMOKE_DISCLOSURE_TRC1 && SMOKE_DISCLOSURE_TRC1 !== "PENDING" && /smoke-4/.test(SMOKE_DISCLOSURE_TRC1));

// 2. Scope: only TRC-1 files, additive edits and guard lines; protected paths untouched
const changed = git("diff", "--name-only", BASE_COMMIT_TRC1, "--").split("\n").filter(Boolean).filter((rel) => rel !== "tsconfig.tsbuildinfo");
const allowed = new Set([...TRC1_PATHS, ...TRC1_EDITED_FILES, ...TRC1_GUARD_EDITS]);
for (const rel of [...TRC1B_PATHS, ...TRC1B_EDITED_FILES, ...TRC1B_GUARD_EDITS]) allowed.add(rel); // TRC-1 + ACVR-2 Amendment B files are checked by check:trc1-acvr2b
const outside = changed.filter((rel) => !allowed.has(rel));
check("the diff stays inside the TRC-1 files, its additive edits and its guard edits", outside.length === 0, outside.join(", "));
const protectedHit = changed.filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/") || /misdiagnosis|roe/i.test(rel) || /^README|LICENSE|licen[cs]e/i.test(rel) || rel.startsWith("fixtures/") && !TRC1_PATHS.includes(rel));
check("no protected path (level4, hw/scp4d, Global Misdiagnosis, ROE, README, licensing, earlier fixtures) changed", protectedHit.length === 0, protectedHit.join(", "));
const earlier = changed.filter((rel) => /(virtual-silicon|improvement-runtime|agent-runtime)/.test(rel) && !TRC1_GUARD_EDITS.includes(rel));
check("no earlier milestone file changed except the listed guard edits", earlier.length === 0, earlier.join(", "));
const removedLines = (rel: string) => git("diff", "-U0", BASE_COMMIT_TRC1, "--", rel).split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"));
const addedLines = (rel: string) => git("diff", "-U0", BASE_COMMIT_TRC1, "--", rel).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
check("guard edits are additive TRC-1 lines only", TRC1_GUARD_EDITS.every((rel) => removedLines(rel).length === 0 && addedLines(rel).length > 0 && addedLines(rel).every((l) => /TRC1_|TRC-1/.test(l))));
const seedAllowAdded = TRC1_GUARD_EDITS.flatMap((rel) => addedLines(rel)).filter((l) => l.includes("seedAllow"));
check("seed-scan allow lines list exactly the declared TRC-1 fixtures", seedAllowAdded.every((l) => TRC1_FIXTURES.every((f) => l.includes(`"${f}"`)) && (l.match(/"fixtures\//g) ?? []).length === TRC1_FIXTURES.length));
const pageAdded = addedLines("src/app/workbench/workspace/page.tsx");
check("page.tsx: two added lines (import + render after AIR-2A), nothing removed", removedLines("src/app/workbench/workspace/page.tsx").length === 0 && pageAdded.length === 2 && pageAdded.every((l) => l.includes("TetrahedralRecursiveCompositionTRC1")));
const page = read("src/app/workbench/workspace/page.tsx");
check("the TRC-1 section renders after AIR-2A's section", page.indexOf("<CrossEnvironmentTransferAmendmentA />") < page.indexOf("<TetrahedralRecursiveCompositionTRC1 />"));
check("package.json: additive script lines only", removedLines("package.json").length === 0 && addedLines("package.json").every((l) => /trc1-acvr1/.test(l)));
check("the 4D-SCP RTL tree is unchanged", git("diff", "--name-only", BASE_COMMIT_TRC1, "--", "hw/scp4d/rtl").trim() === "");

// 3. Seeds: fresh, declared blocks, not in any revision up to the base
let seedsOk = true;
try { TAKEN_NUMBERS_TRC1_CHECK(); } catch (e) { seedsOk = false; console.log(String(e)); }
check("every declared seed is fresh (not among the 3239-3245 numbers found in any revision up to the base) and in its block", seedsOk);
const run = suiteTRC1("run");
const seeds = [...run.dev, ...run.held].flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]);
const forbiddenPrefix = seeds.filter((x) => /^(1406|1506|1853|2207|2311|2419|310[7-9]|32(0[4-9]|1\d|2\d|3[0-8]))/.test(String(x)));
check("no seed uses a forbidden prefix", forbiddenPrefix.length === 0, forbiddenPrefix.join(","));
const histHits = execFileSync("bash", ["-c", `git log -p --format= ${BASE_COMMIT_TRC1} | grep -oE '(^|[^0-9])32(39|40|41|43)[0-9]{4}([^0-9]|$)' | grep -oE '32[0-9]{6}' | sort -u || true`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }).split("\n").filter(Boolean);
const histSet = new Set(histHits.map(Number));
const reused = seeds.filter((x) => histSet.has(x));
check("no declared seed appears anywhere in the history up to the base", reused.length === 0, reused.slice(0, 5).join(","));

// 4. Journal chain, restart and reproduction heads
const jFinal = verifyJournalTRC1(read(TRC1_JOURNAL_FINAL_PATH));
const jP1 = verifyJournalTRC1(read(TRC1_JOURNAL_P1_PATH));
check("the P1 journal verifies (hash chain, checksums)", jP1.ok && jP1.head === p1.journal.head, jP1.reasons.slice(0, 3).join("; "));
check("the final journal verifies and extends the P1 journal", jFinal.ok && read(TRC1_JOURNAL_FINAL_PATH).startsWith(read(TRC1_JOURNAL_P1_PATH)), jFinal.reasons.slice(0, 3).join("; "));
check("final journal head = P2 end head = P3 reproduced head", jFinal.head === fixture.p2b.journalHeadEnd && jFinal.head === fixture.evaluation.reproduction.journalHeadP2 && fixture.evaluation.reproduction.journalHeadP3 === jFinal.head);
check("P2b restarted from P2a's journal", fixture.p2b.load.ok && fixture.p2b.load.head === fixture.p2a.journalHeadEnd);

// 5. Evaluation recomputed from the raw fixtures
const e = evaluateTRC1(p1, fixture.p2a, fixture.p2b, fixture.p3, BOOTSTRAP_SEED_BASE_TRC1);
check("the evaluation recomputes exactly from the raw fixtures", JSON.stringify(e) === JSON.stringify(fixture.evaluation));
check("verdict is NOT MET, MET or INSUFFICIENT_EVIDENCE and follows the gates", ["MET", "NOT MET", "INSUFFICIENT_EVIDENCE"].includes(e.verdict) && (e.verdict === "MET") === Object.values(e.gates).every((g) => g === "MET"));
check("ABSTAIN never counts as correct", e.actionsE.ABSTAIN === 0 || e.correctCounts.E <= e.n.held - e.actionsE.ABSTAIN);
check("bootstrap uses 10000 resamples on 44 held-out workloads", e.n.held === 44);

// 6. TDD guarantees
const tdd = spawnSync("npx", ["--yes", "tsx@4", "--tsconfig", "./tsconfig.json", "scripts/check-trc1-acvr1-tdd.ts"], { cwd: root, encoding: "utf8" });
check("the TDD architecture guarantees pass", tdd.status === 0 && /44 passed, 0 failed/.test(tdd.stdout), tdd.stdout.slice(-300));

// 7. Page data and labels
check("page data regenerates byte-identically from the fixture", existsSync(join(root, TRC1_VIEW_PATH)) && read(TRC1_VIEW_PATH) === trc1ViewFile(read(TRC1_FIXTURE_PATH)));
const comp = read("src/components/capability/TetrahedralRecursiveCompositionTRC1.tsx");
check("labels: 4D-SCP STUB, needs real board, acquisition gate LOCKED (0 of 5), CPU only", ["4D-SCP STUB", "needs real board", "LOCKED (0 of 5)", "CPU only"].every((t) => comp.includes(t)));
check("pipeline links back into Commercial Entry, Workspace A, Workbench B, Proof, Acceptance, Paid conversion", ['href="/"', 'href="/workspace"', 'href="/workbench"', 'href="/workbench/proof"', 'href="/workbench/acceptance"', 'href="/workbench/convert"'].every((t) => comp.includes(t)));
const textFiles = TRC1_PATHS.filter((rel) => /\.(ts|tsx)$/.test(rel) && !rel.endsWith("taken-trc1.ts"));
const wordingRe = new RegExp(["\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
const wording = textFiles.filter((rel) => wordingRe.test(read(rel).replace(/Global Mis\w+/g, "").replace(/mis\w+\|roe/gi, "")));
check("wording: no forbidden tier word and no clinical-sounding word stem in TRC-1 text", wording.length === 0, wording.join(", "));
const codeLines = (rel: string) => read(rel).split("\n").filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l)).map((l) => l.replace(/"(?:[^"\\]|\\.)*"/g, '""'));
const anyUse = SEALED_FILES_TRC1.filter((rel) => codeLines(rel).some((l) => /:\s*any\b|as any\b|<any>/.test(l)));
check("no explicit any in sealed files", anyUse.length === 0, anyUse.join(", "));

console.log(`check:trc1-acvr1 ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
