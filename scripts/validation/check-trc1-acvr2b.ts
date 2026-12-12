/**
 * check:trc1-acvr2b — Amendment B guarantees on the committed evidence (no measurement): seal before results, sealed
 * files unchanged, #113, TRC-1 and every earlier milestone byte-identical apart from the declared additive guard lines,
 * protected paths untouched, fresh seeds, both journals verify and match the P3 heads, the evaluation (A1-A10, N1-N2,
 * original-style G1-G9) recomputes exactly from the raw fixtures, prior NOT MET results intact, TDD, page data
 * regenerated, labels and pipeline links, wording and types. Run: npm run check:trc1-acvr2b
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../../src/lib/capability/engine/hash";
import type { EvaluationTRC1 } from "../../src/engine/trc1";
import type { EvaluationACVR2, P1RawACVR2, P3RawACVR2 } from "../../src/workspace/oversight/gates-acvr2";
import { PolicyMemoryACVR2 } from "../../src/engine/memory/policy-memory";
import { verifyJournalTRC1A } from "../../src/lib/capability/engine/trc1a/self-trc1a";
import { BASE_COMMIT_B, B_PATHS, PRIOR_PREREG_HASH_113, TAKEN_NUMBERS_B_CHECK, suiteB } from "../../src/lib/capability/engine/trc1b/protocol-b";
import { pinnedFilesB, preregistrationCoreB, sealedFilesB } from "../../src/lib/capability/engine/trc1b/prereg-b";
import { SMOKE_DISCLOSURE_B } from "../../src/lib/capability/engine/trc1b/smoke-b";
import { evaluateB, type EvaluationB, type PhaseRawB } from "../../src/lib/capability/engine/trc1b/workspace/gates-b";
import { B_VIEW_PATH, bViewFile } from "../trc1b-post/trc1-acvr2b-view";
import { COMMITS_B } from "../trc1b-post/commits-b";
import { TRC1B_EDITED_FILES, TRC1B_FIXTURES, TRC1B_GUARD_EDITS, TRC1B_PATHS } from "../trc1b-amendment-paths";
import { TRC1C_EDITED_FILES, TRC1C_GUARD_EDITS, TRC1C_PATHS } from "../trc1c-amendment-paths"; // TRC-1 + ACVR-2 Amendment C guard
import { TRC1D_EDITED_FILES, TRC1D_GUARD_EDITS, TRC1D_PATHS } from "../trc1d-amendment-paths"; // TRC-1 + ACVR-2 Amendment D guard
import { TRC1E_EDITED_FILES, TRC1E_GUARD_EDITS, TRC1E_PATHS } from "../trc1e-amendment-paths"; // TRC-1 + ACVR-2 Amendment E guard
import { TRC1F_EDITED_FILES, TRC1F_GUARD_EDITS, TRC1F_PATHS } from "../trc1f-amendment-paths"; // TRC-1 + ACVR-2 Amendment F guard
import { TRC1G_EDITED_FILES, TRC1G_GUARD_EDITS, TRC1G_PATHS } from "../trc1g-amendment-paths"; // TRC-1 + ACVR-2 Amendment G guard
import { TRC1H_EDITED_FILES, TRC1H_GUARD_EDITS, TRC1H_PATHS } from "../trc1h-amendment-paths"; // TRC-1 + ACVR-2 Amendment H guard
import { TRC1I_EDITED_FILES, TRC1I_GUARD_EDITS, TRC1I_PATHS } from "../trc1i-amendment-paths"; // TRC-1 + ACVR-2 Amendment I guard
import { TRC1PC_EDITED_FILES, TRC1PC_GUARD_EDITS, TRC1PC_PATHS } from "../trc1-protocol-clarification-paths"; // agent-runtime family guard: TRC-1 Protocol Clarification (after Amendment I)

const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
let passed = 0, failed = 0;
function check(name: string, ok: boolean, detail = "") { if (ok) passed += 1; else failed += 1; console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` — ${detail.slice(0, 400)}` : ""}`); }
const isAncestor = (a: string, b: string) => spawnSync("git", ["merge-base", "--is-ancestor", a, b], { cwd: root }).status === 0;
const C = COMMITS_B;
const PRE_SEAL_IMPLEMENTATION = "da7c7dc7";

// 1. Preregistration and order
const prereg = JSON.parse(read(B_PATHS.prereg)) as Record<string, unknown> & { preregistrationHash: string; sealedFiles: Record<string, string>; smokeDisclosure: string };
const { preregistrationHash, ...body } = prereg;
check("the preregistration re-hashes to its recorded hash", seal(body, "preregistrationHash").hash === preregistrationHash);
const fx = JSON.parse(read(B_PATHS.result)) as { preregistrationHash: string; seal_commit: string; p1_commit: string; evaluation: EvaluationB; p2a: PhaseRawB; p2b: PhaseRawB; p4: PhaseRawB; p3: P3RawACVR2 };
const p1 = JSON.parse(read(B_PATHS.p1)) as P1RawACVR2 & { preregistrationHash: string; seal_commit: string; journal: { head: string }; policyJournal: { head: string; merkle: string } };
check("results carry the sealed preregistration hash", fx.preregistrationHash === preregistrationHash && p1.preregistrationHash === preregistrationHash && [fx.p2a, fx.p2b, fx.p4].every((p) => (p as unknown as { preregistrationHash: string }).preregistrationHash === preregistrationHash));
check("seal and P1 commits are pinned consistently", fx.seal_commit.startsWith(C.seal!) && p1.seal_commit.startsWith(C.seal!) && fx.p1_commit.startsWith(C.p1!));
check("the preregistration was committed in the seal commit", git("show", `${C.seal}:${B_PATHS.prereg}`) === read(B_PATHS.prereg));
check("no result fixture exists at the seal commit", [B_PATHS.p1, B_PATHS.result, B_PATHS.unitJournalP1, B_PATHS.unitJournalFinal, B_PATHS.policyJournalP1, B_PATHS.policyJournalFinal].every((rel) => spawnSync("git", ["cat-file", "-e", `${C.seal}:${rel}`], { cwd: root }).status !== 0));
check("#113 base -> pre-seal implementation -> seal -> P1 -> result commit order", isAncestor(BASE_COMMIT_B, PRE_SEAL_IMPLEMENTATION) && isAncestor(PRE_SEAL_IMPLEMENTATION, C.seal!) && isAncestor(C.seal!, C.p1!) && isAncestor(C.p1!, C.result!));
const changedSealed = sealedFilesB(root).filter((rel) => sha256Text(read(rel)) !== prereg.sealedFiles[rel]);
check("every sealed Amendment B file is byte-identical to its sealed hash (none added or removed)", changedSealed.length === 0 && sealedFilesB(root).length === Object.keys(prereg.sealedFiles).length, changedSealed.join(", "));
const core = preregistrationCoreB(root) as Record<string, unknown>;
check("the preregistration core recomputes from the tree", Object.entries(core).every(([k, v]) => stableJson(JSON.parse(JSON.stringify(v))) === stableJson(body[k])));
check("the smoke disclosure is sealed and complete", prereg.smokeDisclosure === SMOKE_DISCLOSURE_B && SMOKE_DISCLOSURE_B !== "PENDING");

// 2. Immutability
check("every #113 / TRC-1 file imported read-only is byte-identical to the base", pinnedFilesB(root).every((rel) => sha256Text(read(rel)) === sha256Text(git("show", `${BASE_COMMIT_B}:${rel}`))));
const a = (JSON.parse(read("fixtures/capability/trc1-acvr2/result.json")) as { preregistrationHash: string; evaluation: EvaluationACVR2 });
check("#113's result is intact: NOT MET with A3 and A6 NOT MET, preregistration b0a4cdba…", a.preregistrationHash === PRIOR_PREREG_HASH_113 && a.evaluation.verdict === "NOT MET" && a.evaluation.gates.A3 === "NOT MET" && a.evaluation.gates.A6 === "NOT MET");
const o = (JSON.parse(read("fixtures/capability/trc1-acvr1.json")) as { evaluation: EvaluationTRC1 }).evaluation;
check("TRC-1's original result is intact: NOT MET, ΔC -0.007522", o.verdict === "NOT MET" && o.primary.dC !== null && o.primary.dC.toFixed(6) === "-0.007522");
const changed = git("diff", "--name-only", BASE_COMMIT_B, "--").split("\n").filter(Boolean).filter((rel) => rel !== "tsconfig.tsbuildinfo");
const allowed = new Set([...TRC1B_PATHS, ...TRC1B_EDITED_FILES, ...TRC1B_GUARD_EDITS]);
for (const rel of [...TRC1C_PATHS, ...TRC1C_EDITED_FILES, ...TRC1C_GUARD_EDITS]) allowed.add(rel); // TRC-1 + ACVR-2 Amendment C files are checked by check:trc1-acvr2c
for (const rel of [...TRC1D_PATHS, ...TRC1D_EDITED_FILES, ...TRC1D_GUARD_EDITS]) allowed.add(rel); // TRC-1 + ACVR-2 Amendment D files are checked by check:trc1-acvr2d
for (const rel of [...TRC1E_PATHS, ...TRC1E_EDITED_FILES, ...TRC1E_GUARD_EDITS]) allowed.add(rel); // TRC-1 + ACVR-2 Amendment E files are checked by check:trc1-acvr2e
for (const rel of [...TRC1F_PATHS, ...TRC1F_EDITED_FILES, ...TRC1F_GUARD_EDITS]) allowed.add(rel); // TRC-1 + ACVR-2 Amendment F files are checked by check:trc1-acvr2f
for (const rel of [...TRC1G_PATHS, ...TRC1G_EDITED_FILES, ...TRC1G_GUARD_EDITS]) allowed.add(rel); // TRC-1 + ACVR-2 Amendment G files are checked by check:trc1-acvr2g
for (const rel of [...TRC1H_PATHS, ...TRC1H_EDITED_FILES, ...TRC1H_GUARD_EDITS]) allowed.add(rel); // TRC-1 + ACVR-2 Amendment H files are checked by check:trc1-acvr2h
for (const rel of [...TRC1I_PATHS, ...TRC1I_EDITED_FILES, ...TRC1I_GUARD_EDITS]) allowed.add(rel); // TRC-1 + ACVR-2 Amendment I files are checked by check:trc1-acvr2i
for (const rel of [...TRC1PC_PATHS, ...TRC1PC_EDITED_FILES, ...TRC1PC_GUARD_EDITS]) allowed.add(rel); // agent-runtime family guard: TRC-1 Protocol Clarification (after Amendment I) files, its additive edits and guard edits are checked by check:trc1-protocol-clarification
import { ACV1_EDITED_FILES, ACV1_GUARD_EDITS, ACV1_PATHS } from "../acv1-paths"; for (const rel of [...ACV1_PATHS, ...ACV1_EDITED_FILES, ...ACV1_GUARD_EDITS]) allowed.add(rel); // agent-runtime family guard: Aethel Node v1.0 / ACV-1 (after Amendment I and the TRC-1 Protocol Clarification) files, its additive edits and guard edits are checked by check:acv1
import { ACV2_ALL } from "../acv2-paths"; for (const rel of ACV2_ALL) allowed.add(rel); // agent-runtime family guard: ACV-2 Autonomous Computational Advantage (after Amendment I, the TRC-1 Protocol Clarification and ACV-1) files, its additive edits and guard edits are checked by check:acv2
import { ACV21_ALL } from "../acv21-paths"; for (const rel of ACV21_ALL) allowed.add(rel); // agent-runtime family guard: ACV-2.1 Adaptive Economic Convergence (after ACV-2) files, its additive edits and guard edits are checked by check:acv21
import { ACV22_ALL } from "../acv22-paths"; for (const rel of ACV22_ALL) allowed.add(rel); // agent-runtime family guard: ACV-2.2 Low-Overhead Rational Dispatch (after ACV-2.2) files, its additive edits and guard edits are checked by check:acv22
import { ACV23_ALL } from "../acv23-paths"; for (const rel of ACV23_ALL) allowed.add(rel); // agent-runtime family guard: ACV-2.3 Low-Overhead Rational Dispatch (after ACV-2.2) files, its additive edits and guard edits are checked by check:acv23
import { ACV24_ALL } from "../acv24-paths"; for (const rel of ACV24_ALL) allowed.add(rel); // agent-runtime family guard: ACV-2.4 Robust Probe Cap & Full Economic Convergence (after ACV-2.3) files, its additive edits and guard edits are checked by check:acv24
import { ACV25_ALL } from "../acv25-paths"; for (const rel of ACV25_ALL) allowed.add(rel); // agent-runtime family guard: ACV-2.5 Probe-Scale Exploration Calibration & Zero-Lag Fast-Arm Dispatch (after ACV-2.4) files, its additive edits and guard edits are checked by check:acv25
import { ACV26_ALL } from "../acv26-paths"; for (const rel of ACV26_ALL) allowed.add(rel); // agent-runtime family guard: ACV-2.6 Paired-Incumbent Dispatch & Ultra-Low-Overhead LEAVE_ALONE (after ACV-2.5) files, its additive edits and guard edits are checked by check:acv26
import { ACV27_ALL } from "../acv27-paths"; for (const rel of ACV27_ALL) allowed.add(rel); // agent-runtime family guard: ACV-2.7 Verified Low-Overhead Fast Path & Bounded First-Visit Probing (after ACV-2.6) files, its additive edits and guard edits are checked by check:acv27
import { AETHEL_EXEC_ALL } from "../aethel-exec-paths"; for (const rel of AETHEL_EXEC_ALL) allowed.add(rel); // agent-runtime family guard: aethel.exec/1 production execution contract (after ACV-2.8) files, its additive edit and guard edits are checked by check:aethel-exec
import { SCP4D_SHADOW_ALL } from "../scp4d-shadow-paths"; for (const rel of SCP4D_SHADOW_ALL) allowed.add(rel); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
const outside = changed.filter((rel) => !allowed.has(rel));
check("the diff from the base stays inside Amendment B's files, its additive edits and its guard edits", outside.length === 0, outside.join(", "));
const protectedHit = changed.filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/") || /misdiagnosis|roe/i.test(rel) || /^README|LICENSE|licen[cs]e/i.test(rel) || (rel.startsWith("fixtures/") && !TRC1B_FIXTURES.includes(rel)));
check("no protected path (level4, hw/scp4d, Global Misdiagnosis, ROE, README, licensing, earlier fixtures) changed", protectedHit.length === 0, protectedHit.join(", "));
const removedLines = (rel: string) => git("diff", "-U0", BASE_COMMIT_B, "--", rel).split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"));
const addedLines = (rel: string) => git("diff", "-U0", BASE_COMMIT_B, "--", rel).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
check("guard edits are additive Amendment B lines only", TRC1B_GUARD_EDITS.every((rel) => removedLines(rel).length === 0 && addedLines(rel).length > 0 && addedLines(rel).every((l) => /TRC1B_|Amendment B/.test(l))));
const seedAllowAdded = TRC1B_GUARD_EDITS.flatMap((rel) => addedLines(rel)).filter((l) => l.includes("seedAllow"));
check("seed-scan allow lines list exactly Amendment B's fixtures", seedAllowAdded.length > 0 && seedAllowAdded.every((l) => TRC1B_FIXTURES.every((f) => l.includes(`"${f}"`)) && (l.match(/"fixtures\//g) ?? []).length === TRC1B_FIXTURES.length));
check("the paths file and guard lines were committed before the seal", git("show", `${C.seal}:scripts/trc1b-amendment-paths.ts`) === read("scripts/trc1b-amendment-paths.ts") && TRC1B_GUARD_EDITS.every((rel) => git("show", `${C.seal}:${rel}`) === read(rel)));
const pageAdded = addedLines("src/app/workbench/workspace/page.tsx");
check("page.tsx: two added lines (import + render), nothing removed", removedLines("src/app/workbench/workspace/page.tsx").length === 0 && pageAdded.length === 2 && pageAdded.every((l) => l.includes("TetrahedralACVR2BSection")));
const page = read("src/app/workbench/workspace/page.tsx");
check("the Amendment B section renders after Amendment A's section", page.indexOf("<TetrahedralACVR2Section />") > 0 && page.indexOf("<TetrahedralACVR2Section />") < page.indexOf("<TetrahedralACVR2BSection />"));
check("package.json: additive script lines only", removedLines("package.json").length === 0 && addedLines("package.json").every((l) => /trc1-acvr2b/.test(l)));

// 3. Seeds
let seedsOk = true;
try { TAKEN_NUMBERS_B_CHECK(); } catch (err) { seedsOk = false; console.log(String(err)); }
check("every declared seed is fresh against the taken list and in its block", seedsOk);
const run = suiteB("run");
const seeds = [...run.dev, ...run.s1, ...run.s2].flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]);
const histSet = new Set(execFileSync("bash", ["-c", `git log -p --format= ${BASE_COMMIT_B} | grep -oE '325[3-9][0-9]{4}' | sort -u || true`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\n").filter(Boolean).map(Number));
const reused = [...seeds, run.orderSeed, run.bootstrapSeed, run.verifySeed, run.warmupSeed, run.calibrationSeed, ...run.probeSeeds].filter((x) => histSet.has(x));
check("no declared seed appears anywhere in the history up to the base", reused.length === 0, reused.slice(0, 5).join(","));

// 4. Journals, restarts, reproduction heads
const uP1 = verifyJournalTRC1A(read(B_PATHS.unitJournalP1)), uF = verifyJournalTRC1A(read(B_PATHS.unitJournalFinal));
check("unit journals verify; the final one extends P1's", uP1.ok && uP1.head === p1.journal.head && uF.ok && read(B_PATHS.unitJournalFinal).startsWith(read(B_PATHS.unitJournalP1)));
check("final unit head = P4 end head = P3 reproduced head", uF.head === fx.p4.journalHeadEnd && fx.p3.journalHeadEnd === uF.head);
const pP1 = PolicyMemoryACVR2.load(join(root, B_PATHS.policyJournalP1)), pF = PolicyMemoryACVR2.load(join(root, B_PATHS.policyJournalFinal));
check("policy journals verify; the final one extends P1's", pP1.ok && pP1.head === p1.policyJournal.head && pF.ok && read(B_PATHS.policyJournalFinal).startsWith(read(B_PATHS.policyJournalP1)));
check("restart chain: P2b loaded P2a's end state, P4 loaded P2b's (units and policies)", fx.p2b.load.head === fx.p2a.journalHeadEnd && fx.p4.load.head === fx.p2b.journalHeadEnd && fx.p2b.policyLoad.head === fx.p2a.policyHeadEnd && fx.p4.policyLoad.head === fx.p2b.policyHeadEnd);
check("one policy version, SERVE once per measured workload", pF.memory.policies === 1 && pF.memory.eventKinds().SERVE === 88);

// 5. Evaluation recomputed
const e = evaluateB(p1, fx.p2a, fx.p2b, fx.p4, fx.p3, run.bootstrapSeed);
check("the evaluation (A1-A10, N1-N2, original-style G1-G9) recomputes exactly from the raw fixtures", JSON.stringify(e) === JSON.stringify(fx.evaluation));
check("verdict follows the gates", (e.verdict === "MET") === Object.values(e.gates).every((g) => g === "MET"));
check("88 measured workloads, 42 unseen; learning charged once in full", e.n.sequence === 88 && e.n.unseen === 42 && Math.abs(e.learning.create - p1.learning.total) < 1e-12);
check("ledger and audit chains verify", e.ledgerOk && e.auditOk);

// 6. TDD
const tdd = spawnSync("npx", ["--yes", "tsx@4", "--tsconfig", "./tsconfig.json", "scripts/validation/check-trc1-acvr2b-tdd.ts"], { cwd: root, encoding: "utf8" });
check("TDD guarantees pass", tdd.status === 0 && /33 passed, 0 failed/.test(tdd.stdout), tdd.stdout.slice(-300));

// 7. Page data, labels, wording, types
check("page data regenerates byte-identically from the fixtures", existsSync(join(root, B_VIEW_PATH)) && read(B_VIEW_PATH) === bViewFile(read(B_PATHS.result), read(B_PATHS.p1), read(B_PATHS.prereg), read("fixtures/capability/trc1-acvr2/result.json")));
const comp = read("src/components/capability/TetrahedralACVR2BSection.tsx");
check("labels: 4D-SCP STUB, needs real board, acquisition gate LOCKED (0 of 5), CPU only; prior results shown first", ["4D-SCP STUB", "needs real board", "LOCKED (0 of 5)", "CPU only", "Prior results (permanent history)"].every((s) => comp.includes(s)) && comp.indexOf("data-acvr2b-prior") < comp.indexOf("data-acvr2b-headline"));
check("pipeline links back into Commercial Entry, Workspace A, Workbench B, Proof, Acceptance, Paid conversion", ['href="/"', 'href="/workspace"', 'href="/workbench"', 'href="/workbench/proof"', 'href="/workbench/acceptance"', 'href="/workbench/convert"'].every((s) => comp.includes(s)));
const textFiles = TRC1B_PATHS.filter((rel) => /\.(ts|tsx)$/.test(rel) && !rel.endsWith("taken-b.ts") && existsSync(join(root, rel)));
const wordingRe = new RegExp(["\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
const wording = textFiles.filter((rel) => wordingRe.test(read(rel).replace(/Global Mis\w+/g, "").replace(/mis\w+\|roe/gi, "")));
check("wording: no forbidden tier word and no clinical-sounding word stem in Amendment B text", wording.length === 0, wording.join(", "));
const codeLines = (rel: string) => read(rel).split("\n").filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l)).map((l) => l.replace(/"(?:[^"\\]|\\.)*"/g, '""'));
const ANY_WORD = ["a", "n", "y"].join("");
const ANY_RE = new RegExp(`:\\s*${ANY_WORD}\\b|as ${ANY_WORD}\\b|<${ANY_WORD}>`);
const anyUse = textFiles.filter((rel) => codeLines(rel).some((l) => ANY_RE.test(l)));
check("no explicit any in Amendment B files", anyUse.length === 0, anyUse.join(", "));

console.log(`check:trc1-acvr2b ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
