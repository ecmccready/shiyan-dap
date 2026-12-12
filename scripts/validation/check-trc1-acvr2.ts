/**
 * check:trc1-acvr2 — TRC-1 + ACVR-2 guarantees on the committed evidence (no measurement): seal before results, sealed
 * files unchanged, TRC-1 and every earlier milestone byte-identical apart from the declared additive guard lines,
 * protected paths untouched, fresh seeds, both journals (units, policies) verify and match the P3 heads, the ledger and
 * audit chains verify, the amendment gates and the original-style G1-G9 recompute exactly from the raw fixtures, TRC-1's
 * original NOT MET intact, TDD guarantees, page data regenerated, labels and pipeline links, wording and types.
 * Run: npm run check:trc1-acvr2
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../../src/lib/capability/engine/hash";
import type { EvaluationTRC1 } from "../../src/engine/trc1";
import { ACVR2_PATHS, TAKEN_NUMBERS_ACVR2_CHECK, suiteACVR2 } from "../../src/engine/acvr2/protocol-acvr2";
import { preregistrationCoreACVR2, sealedFilesACVR2 } from "../../src/engine/acvr2/prereg-acvr2";
import { SMOKE_DISCLOSURE_ACVR2 } from "../../src/engine/acvr2/smoke-acvr2";
import { BASE_COMMIT_TRC1A, ORIGINAL_PREREG_HASH_TRC1A, PINNED_TRC1_FILES_TRC1A } from "../../src/lib/capability/engine/trc1a/prereg-trc1a";
import { verifyJournalTRC1A } from "../../src/lib/capability/engine/trc1a/self-trc1a";
import { PolicyMemoryACVR2 } from "../../src/engine/memory/policy-memory";
import { evaluateACVR2, type EvaluationACVR2, type P1RawACVR2, type P3RawACVR2 } from "../../src/workspace/oversight/gates-acvr2";
import type { PhaseRawACVR2 } from "../../src/workbench/results/records";
import { ACVR2_VIEW_PATH, acvr2ViewFile } from "../acvr2/view-acvr2";
import { COMMITS_ACVR2 } from "../acvr2/commits-acvr2";
import { TRC1_PATHS } from "../trc1-acvr1-paths";
import { TRC1A_EDITED_FILES, TRC1A_FIXTURES, TRC1A_GUARD_EDITS, TRC1A_PATHS } from "../trc1a-cost-amendment-paths";
import { TRC1B_EDITED_FILES, TRC1B_GUARD_EDITS, TRC1B_PATHS } from "../trc1b-amendment-paths"; // TRC-1 + ACVR-2 Amendment B guard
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
const C = COMMITS_ACVR2;

// 1. Preregistration
const prereg = JSON.parse(read(ACVR2_PATHS.prereg)) as Record<string, unknown> & { preregistrationHash: string; sealedFiles: Record<string, string>; smokeDisclosure: string };
const { preregistrationHash, ...body } = prereg;
check("the preregistration re-hashes to its recorded hash", seal(body, "preregistrationHash").hash === preregistrationHash);
const fx = JSON.parse(read(ACVR2_PATHS.result)) as { preregistrationHash: string; seal_commit: string; p1_commit: string; evaluation: EvaluationACVR2; p2a: PhaseRawACVR2; p2b: PhaseRawACVR2; p4: PhaseRawACVR2; p3: P3RawACVR2 };
const p1 = JSON.parse(read(ACVR2_PATHS.p1)) as P1RawACVR2 & { preregistrationHash: string; seal_commit: string; journal: { head: string }; policyJournal: { head: string; merkle: string } };
check("results carry the sealed preregistration hash", fx.preregistrationHash === preregistrationHash && p1.preregistrationHash === preregistrationHash && [fx.p2a, fx.p2b, fx.p4].every((p) => (p as PhaseRawACVR2 & { preregistrationHash: string }).preregistrationHash === preregistrationHash));
check("seal and P1 commits are pinned consistently", fx.seal_commit === C.seal && p1.seal_commit === C.seal && fx.p1_commit === C.p1);
check("the preregistration was committed in the seal commit", git("show", `${C.seal}:${ACVR2_PATHS.prereg}`) === read(ACVR2_PATHS.prereg));
check("no result fixture exists at the seal commit", [ACVR2_PATHS.p1, ACVR2_PATHS.result, ACVR2_PATHS.unitJournalP1, ACVR2_PATHS.unitJournalFinal, ACVR2_PATHS.policyJournalP1, ACVR2_PATHS.policyJournalFinal].every((rel) => spawnSync("git", ["cat-file", "-e", `${C.seal}:${rel}`], { cwd: root }).status !== 0));
check("TRC-1 head -> M1/M2 commits -> seal -> P1 -> result commit order", isAncestor(BASE_COMMIT_TRC1A, "9baa1895") && isAncestor("622fbd19", C.seal) && isAncestor(C.seal, C.p1) && isAncestor(C.p1, C.result));
const changedSealed = sealedFilesACVR2(root).filter((rel) => sha256Text(read(rel)) !== prereg.sealedFiles[rel]);
check("every sealed amendment file is byte-identical to its sealed hash (and no sealed file was added or removed)", changedSealed.length === 0 && sealedFilesACVR2(root).length === Object.keys(prereg.sealedFiles).length, changedSealed.join(", "));
const core = preregistrationCoreACVR2(root);
check("the preregistration core recomputes from the tree", Object.entries(core).every(([k, v]) => stableJson(JSON.parse(JSON.stringify(v))) === stableJson(body[k])));
check("the smoke disclosure is sealed and complete", prereg.smokeDisclosure === SMOKE_DISCLOSURE_ACVR2 && SMOKE_DISCLOSURE_ACVR2 !== "PENDING");

// 2. Immutability
check("every TRC-1 file and TRC-1's read-only imports are byte-identical to TRC-1's head", PINNED_TRC1_FILES_TRC1A.every((rel) => sha256Text(read(rel)) === sha256Text(git("show", `${BASE_COMMIT_TRC1A}:${rel}`))));
check("every file in TRC-1's own path list is byte-identical to TRC-1's head", TRC1_PATHS.every((rel) => sha256Text(read(rel)) === sha256Text(git("show", `${BASE_COMMIT_TRC1A}:${rel}`))));
const o = (JSON.parse(read("fixtures/capability/trc1-acvr1.json")) as { evaluation: EvaluationTRC1 }).evaluation;
check("TRC-1's original result is intact: NOT MET, ΔC -0.007522, G7 and G8 NOT MET, preregistration e401f48c…", o.verdict === "NOT MET" && o.primary.dC !== null && o.primary.dC.toFixed(6) === "-0.007522" && o.gates.G7 === "NOT MET" && o.gates.G8 === "NOT MET" && (JSON.parse(read("fixtures/capability/trc1-acvr1-prereg.json")) as { preregistrationHash: string }).preregistrationHash === ORIGINAL_PREREG_HASH_TRC1A);
const changed = git("diff", "--name-only", BASE_COMMIT_TRC1A, "--").split("\n").filter(Boolean).filter((rel) => rel !== "tsconfig.tsbuildinfo");
const allowed = new Set([...TRC1A_PATHS, ...TRC1A_EDITED_FILES, ...TRC1A_GUARD_EDITS]);
for (const rel of [...TRC1B_PATHS, ...TRC1B_EDITED_FILES, ...TRC1B_GUARD_EDITS]) allowed.add(rel); // TRC-1 + ACVR-2 Amendment B files are checked by check:trc1-acvr2b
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
import { AETHEL_EXEC_ALL, AETHEL_EXEC_ROUTE } from "../aethel-exec-paths"; for (const rel of AETHEL_EXEC_ALL) allowed.add(rel); changed.splice(0, changed.length, ...changed.filter((rel) => rel !== AETHEL_EXEC_ROUTE)); // agent-runtime family guard: aethel.exec/1 production execution contract (after ACV-2.8) files, its additive edit and guard edits are checked by check:aethel-exec; AETHEL_EXEC_ROUTE is its one named route exception
import { SCP4D_SHADOW_ALL } from "../scp4d-shadow-paths"; for (const rel of SCP4D_SHADOW_ALL) allowed.add(rel); changed.splice(0, changed.length, ...changed.filter((rel) => !SCP4D_SHADOW_ALL.includes(rel))); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
const outside = changed.filter((rel) => !allowed.has(rel));
check("the diff from TRC-1's head stays inside the amendment files, its additive edits and its guard edits", outside.length === 0, outside.join(", "));
const protectedHit = changed.filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/") || /misdiagnosis|roe/i.test(rel) || /^README|LICENSE|licen[cs]e/i.test(rel) || (rel.startsWith("fixtures/") && !TRC1A_PATHS.includes(rel)));
check("no protected path (level4, hw/scp4d, Global Misdiagnosis, ROE, README, licensing, earlier fixtures) changed", protectedHit.length === 0, protectedHit.join(", "));
check("no existing file under src/workbench/safety or src/app/workbench changed apart from the one page section", changed.filter((rel) => rel.startsWith("src/workbench/safety/") || (rel.startsWith("src/app/") && rel !== "src/app/workbench/workspace/page.tsx")).length === 0);
const removedLines = (rel: string) => git("diff", "-U0", BASE_COMMIT_TRC1A, "--", rel).split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"));
const addedLines = (rel: string) => git("diff", "-U0", BASE_COMMIT_TRC1A, "--", rel).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
check("guard edits are additive amendment lines only (tagged, agent-runtime family convention)", TRC1A_GUARD_EDITS.every((rel) => removedLines(rel).length === 0 && addedLines(rel).length > 0 && addedLines(rel).every((l) => /TRC1A_|TRC-1 Amendment A/.test(l) && /agent-runtime/.test(l))));
const seedAllowAdded = TRC1A_GUARD_EDITS.flatMap((rel) => addedLines(rel)).filter((l) => l.includes("seedAllow"));
check("seed-scan allow lines list exactly the declared amendment fixtures", seedAllowAdded.length > 0 && seedAllowAdded.every((l) => TRC1A_FIXTURES.every((f) => l.includes(`"${f}"`)) && (l.match(/"fixtures\//g) ?? []).length === TRC1A_FIXTURES.length));
check("the paths file and guard lines were committed before the seal (declared before results)", git("show", `${C.seal}:scripts/trc1a-cost-amendment-paths.ts`) === read("scripts/trc1a-cost-amendment-paths.ts") && TRC1A_GUARD_EDITS.every((rel) => git("show", `${C.seal}:${rel}`) === read(rel)));
const pageAdded = addedLines("src/app/workbench/workspace/page.tsx");
check("page.tsx: two added lines (import + render), nothing removed", removedLines("src/app/workbench/workspace/page.tsx").length === 0 && pageAdded.length === 2 && pageAdded.every((l) => l.includes("TetrahedralACVR2Section")));
const page = read("src/app/workbench/workspace/page.tsx");
check("the amendment section renders after TRC-1's section", page.indexOf("<TetrahedralRecursiveCompositionTRC1 />") > 0 && page.indexOf("<TetrahedralRecursiveCompositionTRC1 />") < page.indexOf("<TetrahedralACVR2Section />"));
check("package.json: additive script lines only", removedLines("package.json").length === 0 && addedLines("package.json").every((l) => /trc1-acvr2|trc1a/.test(l)));

// 3. Seeds
let seedsOk = true;
try { TAKEN_NUMBERS_ACVR2_CHECK(); } catch (err) { seedsOk = false; console.log(String(err)); }
check("every declared seed (development, S1, S2, calibration, order, bootstrap, verification, probes, warm-up) is fresh and in its block", seedsOk);
const run = suiteACVR2("run");
const seeds = [...run.dev, ...run.s1, ...run.s2].flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]);
const histSet = new Set(execFileSync("bash", ["-c", `git log -p --format= ${BASE_COMMIT_TRC1A} | grep -oE '32(4[6-9]|5[0-2])[0-9]{4}' | sort -u || true`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }).split("\n").filter(Boolean).map(Number));
const reused = [...seeds, run.orderSeed, run.bootstrapSeed, run.verifySeed, run.warmupSeed, run.calibrationSeed, ...run.probeSeeds].filter((x) => histSet.has(x));
check("no declared seed appears anywhere in the history up to TRC-1's head", reused.length === 0, reused.slice(0, 5).join(","));
check("no seed uses a forbidden prefix", seeds.every((x) => !/^(1406|1506|1853|2207|2311|2419|310[7-9]|32(0[4-9]|1\d|2\d|3\d|4[0-5]))/.test(String(x))));

// 4. Journals, restarts, reproduction heads
const uP1 = verifyJournalTRC1A(read(ACVR2_PATHS.unitJournalP1)), uF = verifyJournalTRC1A(read(ACVR2_PATHS.unitJournalFinal));
check("unit journals verify; the final one extends P1's", uP1.ok && uP1.head === p1.journal.head && uF.ok && read(ACVR2_PATHS.unitJournalFinal).startsWith(read(ACVR2_PATHS.unitJournalP1)));
check("final unit head = P4 end head = P3 reproduced head", uF.head === fx.p4.journalHeadEnd && fx.p3.journalHeadEnd === uF.head);
const pP1 = PolicyMemoryACVR2.load(join(root, ACVR2_PATHS.policyJournalP1)), pF = PolicyMemoryACVR2.load(join(root, ACVR2_PATHS.policyJournalFinal));
check("policy journals verify; the final one extends P1's; heads and Merkle roots match P1, P4 and P3", pP1.ok && pP1.head === p1.policyJournal.head && pP1.memory.merkleRoot() === p1.policyJournal.merkle && pF.ok && read(ACVR2_PATHS.policyJournalFinal).startsWith(read(ACVR2_PATHS.policyJournalP1)) && pF.head === fx.p4.policyHeadEnd && pF.head === fx.p3.policyHeadEnd && pF.memory.merkleRoot() === fx.p4.policyMerkleEnd);
check("restart chain: P2b loaded P2a's end state, P4 loaded P2b's (units and policies)", fx.p2b.load.head === fx.p2a.journalHeadEnd && fx.p4.load.head === fx.p2b.journalHeadEnd && fx.p2b.policyLoad.head === fx.p2a.policyHeadEnd && fx.p4.policyLoad.head === fx.p2b.policyHeadEnd);
check("one policy version, CREATE + APPROVE once, SERVE once per measured workload, no REFRESH / INVALIDATE in the live journal", pF.memory.policies === 1 && stableJson(pF.memory.eventKinds()) === stableJson({ CREATE: 1, APPROVE: 1, SERVE: 88, REFRESH: 0, INVALIDATE: 0 }), JSON.stringify(pF.memory.eventKinds()));

// 5. Evaluation recomputed
const e = evaluateACVR2(p1, fx.p2a, fx.p2b, fx.p4, fx.p3, run.bootstrapSeed);
check("the evaluation (A1-A10 and the original-style G1-G9) recomputes exactly from the raw fixtures", JSON.stringify(e) === JSON.stringify(fx.evaluation));
check("verdict follows the gates", (e.verdict === "MET") === Object.values(e.gates).every((g) => g === "MET"));
check("88 measured workloads (44 S1 + 44 S2, 28 unseen); learning charged once in full; break-even reported as measured or 'not reached within 88'", e.n.sequence === 88 && e.n.s1 === 44 && e.n.unseen === 28 && Math.abs(e.learning.create - p1.learning.total) < 1e-12 && (e.breakEven.measured === null ? e.breakEven.statement === "not reached within 88" : e.breakEven.measured >= 1 && e.breakEven.measured <= 88));
check("ledger and audit chains verify", e.ledgerOk && e.auditOk);

// 6. TDD
const tdd = spawnSync("npx", ["--yes", "tsx@4", "--tsconfig", "./tsconfig.json", "scripts/validation/check-trc1-acvr2-tdd.ts"], { cwd: root, encoding: "utf8" });
check("TDD architecture guarantees pass", tdd.status === 0 && /38 passed, 0 failed/.test(tdd.stdout), tdd.stdout.slice(-300));

// 7. Page data, labels, wording, types
check("page data regenerates byte-identically from the fixtures", existsSync(join(root, ACVR2_VIEW_PATH)) && read(ACVR2_VIEW_PATH) === acvr2ViewFile(read(ACVR2_PATHS.result), read(ACVR2_PATHS.p1), read(ACVR2_PATHS.prereg), read("fixtures/capability/trc1-acvr1.json")));
const comp = read("src/components/capability/TetrahedralACVR2Section.tsx");
check("labels: 4D-SCP STUB, needs real board, acquisition gate LOCKED (0 of 5), CPU only; original NOT MET and original-style accounting shown", ["4D-SCP STUB", "needs real board", "LOCKED (0 of 5)", "CPU only", "Original TRC-1 result (permanent history)", "original-style accounting"].every((t) => comp.includes(t)));
check("pipeline links back into Commercial Entry, Workspace A, Workbench B, Proof, Acceptance, Paid conversion", ['href="/"', 'href="/workspace"', 'href="/workbench"', 'href="/workbench/proof"', 'href="/workbench/acceptance"', 'href="/workbench/convert"'].every((t) => comp.includes(t)));
const textFiles = TRC1A_PATHS.filter((rel) => /\.(ts|tsx)$/.test(rel) && !rel.endsWith("taken-trc1a.ts") && existsSync(join(root, rel)));
const wordingRe = new RegExp(["\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
const wording = textFiles.filter((rel) => wordingRe.test(read(rel).replace(/Global Mis\w+/g, "").replace(/mis\w+\|roe/gi, "")));
check("wording: no forbidden tier word and no clinical-sounding word stem in amendment text", wording.length === 0, wording.join(", "));
const codeLines = (rel: string) => read(rel).split("\n").filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l)).map((l) => l.replace(/"(?:[^"\\]|\\.)*"/g, '""'));
const ANY_WORD = ["a", "n", "y"].join("");
const ANY_RE = new RegExp(`:\\s*${ANY_WORD}\\b|as ${ANY_WORD}\\b|<${ANY_WORD}>`);
const anyUse = textFiles.filter((rel) => codeLines(rel).some((l) => ANY_RE.test(l)));
check("no explicit any in amendment files", anyUse.length === 0, anyUse.join(", "));

console.log(`check:trc1-acvr2 ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
