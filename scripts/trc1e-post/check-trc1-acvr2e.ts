/**
 * check:trc1-acvr2e — Amendment E guarantees on the committed evidence (no measurement): seal before results, sealed
 * files unchanged, #116, #115, #114, #113, TRC-1 and every earlier milestone byte-identical apart from the declared
 * additive guard lines, protected paths untouched, fresh seeds, journals verify and match the P3 heads, the evaluation
 * (A1-A10, N1-N2, NC1-NC5, EW1-EW3, DP1, EP1, EP2, closure table, original-style G1-G9) recomputes exactly from the raw
 * fixtures, E2's merged sweep records, prior NOT MET results intact, TDD, page data regenerated, labels and pipeline
 * links, wording and types. Run: npm run check:trc1-acvr2e
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../../src/lib/capability/engine/hash";
import type { EvaluationTRC1 } from "../../src/engine/trc1";
import type { EvaluationACVR2, P1RawACVR2, P3RawACVR2 } from "../../src/workspace/oversight/gates-acvr2";
import type { EvaluationB, PhaseRawB } from "../../src/lib/capability/engine/trc1b/workspace/gates-b";
import type { EnterpriseRawC, EvaluationC } from "../../src/lib/capability/engine/trc1c/workspace/gates-c";
import { PolicyMemoryACVR2 } from "../../src/engine/memory/policy-memory";
import { verifyJournalTRC1A } from "../../src/lib/capability/engine/trc1a/self-trc1a";
import type { EvaluationD } from "../../src/lib/capability/engine/trc1d/workspace/gates-d";
import { BASE_COMMIT_E, E_PATHS, PRIOR_PREREG_HASH_113_E, PRIOR_PREREG_HASH_114_E, PRIOR_PREREG_HASH_115_E, PRIOR_PREREG_HASH_116, TAKEN_NUMBERS_E_CHECK, suiteE } from "../../src/lib/capability/engine/trc1e/protocol-e";
import { pinnedFilesE, preregistrationCoreE, sealedFilesE } from "../../src/lib/capability/engine/trc1e/prereg-e";
import { SMOKE_DISCLOSURE_E } from "../../src/lib/capability/engine/trc1e/smoke-e";
import { evaluateE, type EvaluationE } from "../../src/lib/capability/engine/trc1e/workspace/gates-e";
import { E_VIEW_PATH, eViewFile, eViewInputs } from "./trc1-acvr2e-view";
import { TRC1E_EDITED_FILES, TRC1E_EXPECTED_EFFECTS, TRC1E_FIXTURES, TRC1E_GUARD_EDITS, TRC1E_PATHS } from "../trc1e-amendment-paths";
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
/** Commits of this amendment (fixed after the drive). */
const C = { preSealImplementation: "5fa49c16", seal: "f2a37743", p1: "292cf1e4", result: "d4ab3821" } as const;

// 1. Preregistration and order
const prereg = JSON.parse(read(E_PATHS.prereg)) as Record<string, unknown> & { preregistrationHash: string; sealedFiles: Record<string, string>; smokeDisclosure: string };
const { preregistrationHash, ...body } = prereg;
check("the preregistration re-hashes to its recorded hash", seal(body, "preregistrationHash").hash === preregistrationHash);
const fx = JSON.parse(read(E_PATHS.result)) as { preregistrationHash: string; seal_commit: string; p1_commit: string; evaluation: EvaluationE; p2a: PhaseRawB; p2b: PhaseRawB; p4: PhaseRawB; p5: PhaseRawB; p3: P3RawACVR2; pe: EnterpriseRawC; pe3: EnterpriseRawC };
const p1 = JSON.parse(read(E_PATHS.p1)) as P1RawACVR2 & { preregistrationHash: string; seal_commit: string; journal: { head: string }; policyJournal: { head: string; merkle: string } };
check("results carry the sealed preregistration hash (P1, P2a, P2b, P4, P5, PE, PE3)", fx.preregistrationHash === preregistrationHash && p1.preregistrationHash === preregistrationHash && [fx.p2a, fx.p2b, fx.p4, fx.p5].every((p) => (p as unknown as { preregistrationHash: string }).preregistrationHash === preregistrationHash) && fx.pe.preregistrationHash === preregistrationHash && fx.pe3.preregistrationHash === preregistrationHash);
check("seal and P1 commits are pinned consistently", fx.seal_commit.startsWith(C.seal) && p1.seal_commit.startsWith(C.seal) && fx.p1_commit.startsWith(C.p1));
check("the preregistration was committed in the seal commit", git("show", `${C.seal}:${E_PATHS.prereg}`) === read(E_PATHS.prereg));
check("no result fixture exists at the seal commit", [E_PATHS.p1, E_PATHS.result, E_PATHS.unitJournalP1, E_PATHS.unitJournalFinal, E_PATHS.policyJournalP1, E_PATHS.policyJournalFinal].every((rel) => spawnSync("git", ["cat-file", "-e", `${C.seal}:${rel}`], { cwd: root }).status !== 0));
check("#116 merge base -> pre-seal implementation -> seal (with guards) -> P1 -> result commit order", isAncestor(BASE_COMMIT_E, C.preSealImplementation) && isAncestor(C.preSealImplementation, C.seal) && isAncestor(C.seal, C.p1) && isAncestor(C.p1, C.result));
const changedSealed = sealedFilesE(root).filter((rel) => sha256Text(read(rel)) !== prereg.sealedFiles[rel]);
check("every sealed Amendment E file is byte-identical to its sealed hash (none added or removed)", changedSealed.length === 0 && sealedFilesE(root).length === Object.keys(prereg.sealedFiles).length, changedSealed.join(", "));
const core = preregistrationCoreE(root) as Record<string, unknown>;
check("the preregistration core recomputes from the tree", Object.entries(core).every(([k, v]) => stableJson(JSON.parse(JSON.stringify(v))) === stableJson(body[k])));
check("the smoke disclosure is sealed and complete", prereg.smokeDisclosure === SMOKE_DISCLOSURE_E && SMOKE_DISCLOSURE_E !== "PENDING");

// 2. Immutability
check("every #116 / #115 / #114 / #113 / TRC-1 file and fixture imported read-only is byte-identical to the base", pinnedFilesE(root).every((rel) => sha256Text(read(rel)) === sha256Text(git("show", `${BASE_COMMIT_E}:${rel}`))));
const dd = JSON.parse(read("fixtures/capability/trc1-acvr2d/result.json")) as { preregistrationHash: string; evaluation: EvaluationD };
check("#116's result is intact: NOT MET with A6, A9 and NC2 NOT MET, preregistration 062fe9a6…", dd.preregistrationHash === PRIOR_PREREG_HASH_116 && dd.evaluation.verdict === "NOT MET" && Object.entries(dd.evaluation.gates).filter(([, v]) => v !== "MET").map(([k]) => k).join(",") === "A6,A9,NC2");
const cc = JSON.parse(read("fixtures/capability/trc1-acvr2c/result.json")) as { preregistrationHash: string; evaluation: EvaluationC };
check("#115's result is intact: NOT MET with A4 and NC2 NOT MET, preregistration 0984c2b7…", cc.preregistrationHash === PRIOR_PREREG_HASH_115_E && cc.evaluation.verdict === "NOT MET" && Object.entries(cc.evaluation.gates).filter(([, v]) => v !== "MET").map(([k]) => k).join(",") === "A4,NC2");
const b = JSON.parse(read("fixtures/capability/trc1-acvr2b/result.json")) as { preregistrationHash: string; evaluation: EvaluationB };
check("#114's result is intact: NOT MET with A3, A4, A5, A6, A9 NOT MET, preregistration f7258dbf…", b.preregistrationHash === PRIOR_PREREG_HASH_114_E && b.evaluation.verdict === "NOT MET" && ["A3", "A4", "A5", "A6", "A9"].every((g) => (b.evaluation.gates as Record<string, string>)[g] === "NOT MET"));
const a = JSON.parse(read("fixtures/capability/trc1-acvr2/result.json")) as { preregistrationHash: string; evaluation: EvaluationACVR2 };
check("#113's result is intact: NOT MET with A3 and A6 NOT MET, preregistration b0a4cdba…", a.preregistrationHash === PRIOR_PREREG_HASH_113_E && a.evaluation.verdict === "NOT MET" && a.evaluation.gates.A3 === "NOT MET" && a.evaluation.gates.A6 === "NOT MET");
const o = (JSON.parse(read("fixtures/capability/trc1-acvr1.json")) as { evaluation: EvaluationTRC1 }).evaluation;
check("TRC-1's original result is intact: NOT MET, ΔC -0.007522", o.verdict === "NOT MET" && o.primary.dC !== null && o.primary.dC.toFixed(6) === "-0.007522");
const changed = git("diff", "--name-only", BASE_COMMIT_E, "--").split("\n").filter(Boolean).filter((rel) => rel !== "tsconfig.tsbuildinfo");
const allowed = new Set([...TRC1E_PATHS, ...TRC1E_EDITED_FILES, ...TRC1E_GUARD_EDITS]);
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
check("the diff from the base stays inside Amendment E's files, its additive edits and its guard edits", outside.length === 0, outside.join(", "));
const protectedHit = changed.filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/") || /misdiagnosis|roe/i.test(rel) || /^README|LICENSE|licen[cs]e/i.test(rel) || (rel.startsWith("fixtures/") && !TRC1E_FIXTURES.includes(rel)));
check("no protected path (level4, hw/scp4d, Global Misdiagnosis, ROE, README, licensing, earlier fixtures) changed", protectedHit.length === 0, protectedHit.join(", "));
const removedLines = (rel: string) => git("diff", "-U0", BASE_COMMIT_E, "--", rel).split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"));
const addedLines = (rel: string) => git("diff", "-U0", BASE_COMMIT_E, "--", rel).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
check("guard edits are additive Amendment E lines only", TRC1E_GUARD_EDITS.every((rel) => removedLines(rel).length === 0 && addedLines(rel).length > 0 && addedLines(rel).every((l) => /TRC1E_|Amendment E/.test(l))));
const seedAllowAdded = TRC1E_GUARD_EDITS.flatMap((rel) => addedLines(rel)).filter((l) => l.includes("seedAllow"));
check("seed-scan allow lines list exactly Amendment E's fixtures", seedAllowAdded.length > 0 && seedAllowAdded.every((l) => TRC1E_FIXTURES.every((f) => l.includes(`"${f}"`)) && (l.match(/"fixtures\//g) ?? []).length === TRC1E_FIXTURES.length));
check("the paths file (with every expected effect on earlier checks) and guard lines were committed in the seal commit, before results", TRC1E_EXPECTED_EFFECTS.length >= 4 && git("show", `${C.seal}:scripts/trc1e-amendment-paths.ts`) === read("scripts/trc1e-amendment-paths.ts") && TRC1E_GUARD_EDITS.every((rel) => git("show", `${C.seal}:${rel}`) === read(rel)));
const pageAdded = addedLines("src/app/workbench/workspace/page.tsx");
check("page.tsx: two added lines (import + render), nothing removed", removedLines("src/app/workbench/workspace/page.tsx").length === 0 && pageAdded.length === 2 && pageAdded.every((l) => l.includes("TetrahedralACVR2ESection")));
const page = read("src/app/workbench/workspace/page.tsx");
check("the Amendment E section renders after Amendment D's section", page.indexOf("<TetrahedralACVR2DSection />") > 0 && page.indexOf("<TetrahedralACVR2DSection />") < page.indexOf("<TetrahedralACVR2ESection />"));
check("package.json: additive script lines only", removedLines("package.json").length === 0 && addedLines("package.json").every((l) => /trc1-acvr2e/.test(l)));

// 3. Seeds
let seedsOk = true;
try { TAKEN_NUMBERS_E_CHECK(); } catch (err) { seedsOk = false; console.log(String(err)); }
check("every declared seed is fresh against the taken list and in its block", seedsOk);
const run = suiteE("run");
const seeds = [...run.dev, ...run.s1, ...run.s2, ...run.s3].flatMap((w) => [w.gen.seed, w.gen.ruleSeed!]);
const histSet = new Set(execFileSync("bash", ["-c", `git log -p --format= ${BASE_COMMIT_E} | grep -oE '327[4-9][0-9]{4}' | sort -u || true`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\n").filter(Boolean).map(Number));
const reused = [...seeds, run.orderSeed, run.bootstrapSeed, run.verifySeed, run.warmupSeed, run.calibrationSeed, run.baggingSeed, run.enterpriseSeed, ...run.probeSeeds].filter((x) => histSet.has(x));
check("no declared seed appears anywhere in the history up to the base", reused.length === 0, reused.slice(0, 5).join(","));

// 4. Journals, restarts, reproduction heads
const uP1 = verifyJournalTRC1A(read(E_PATHS.unitJournalP1)), uF = verifyJournalTRC1A(read(E_PATHS.unitJournalFinal));
check("unit journals verify; the final one extends P1's", uP1.ok && uP1.head === p1.journal.head && uF.ok && read(E_PATHS.unitJournalFinal).startsWith(read(E_PATHS.unitJournalP1)));
check("P4 end head = P3 reproduced head; final unit head = P5 end head (S3 appended after P4)", fx.p3.journalHeadEnd === fx.p4.journalHeadEnd && uF.head === fx.p5.journalHeadEnd);
const pP1 = PolicyMemoryACVR2.load(join(root, E_PATHS.policyJournalP1)), pF = PolicyMemoryACVR2.load(join(root, E_PATHS.policyJournalFinal));
check("policy journals verify; the final one extends P1's", pP1.ok && pP1.head === p1.policyJournal.head && pF.ok && read(E_PATHS.policyJournalFinal).startsWith(read(E_PATHS.policyJournalP1)));
check("restart chain: P2b loaded P2a's end state, P4 loaded P2b's, P5 loaded P4's (units and policies)", fx.p2b.load.head === fx.p2a.journalHeadEnd && fx.p4.load.head === fx.p2b.journalHeadEnd && fx.p5.load.head === fx.p4.journalHeadEnd && fx.p2b.policyLoad.head === fx.p2a.policyHeadEnd && fx.p4.policyLoad.head === fx.p2b.policyHeadEnd && fx.p5.policyLoad.head === fx.p4.policyHeadEnd);
check("one policy version, SERVE once per measured workload (88 carried + 88 POWER)", pF.memory.policies === 1 && pF.memory.eventKinds().SERVE === 176 && (fx.p4.policyKindsEnd as Record<string, number>).SERVE === 88);

// 5. Evaluation recomputed
const sealCommitEpochMs = Number(git("show", "-s", "--format=%ct", fx.seal_commit).trim()) * 1000;
const e = evaluateE(p1, fx.p2a, fx.p2b, fx.p4, fx.p5, fx.p3, run.bootstrapSeed, { pe: fx.pe, pe3: fx.pe3, sealedHash: preregistrationHash, sealCommitEpochMs });
check("the evaluation (A1-A10, N1-N2, NC1-NC5, EW1-EW3, DP1, EP1, EP2, closure table, original-style G1-G9) recomputes exactly from the raw fixtures", JSON.stringify(e) === JSON.stringify(fx.evaluation));
check("verdict follows the carried gates; DP1, EP1 and EP2 stay outside", (e.verdict === "MET") === Object.values(e.gates).every((g) => g === "MET") && !["DP1", "EP1", "EP2"].some((g) => g in e.gates));
check("EP1 / EP2 cover 176 workloads (84 unseen); closure table has ten rows", e.power !== null && e.power.n.sequence === 176 && e.power.n.unseen === 84 && e.closure.length === 10);
const sweepRuns = [fx.p2a, fx.p2b, fx.p4, fx.p5].flatMap((p) => p.runs).filter((r) => r.arm.startsWith("E@")) as (PhaseRawB["runs"][number] & { sweepRepeat?: { pricedRuns: number[]; correctRuns: boolean[] } })[];
check("E2: every held-out sweep record carries two runs and keeps the lower priced one, correct only if both are", sweepRuns.length > 0 && sweepRuns.every((r) => r.sweepRepeat !== undefined && r.sweepRepeat.pricedRuns.length === 2 && r.priced === Math.min(...r.sweepRepeat.pricedRuns) && r.correct === r.sweepRepeat.correctRuns.every(Boolean)));
check("DP1 covers 176 workloads (S3: 88, every run correct)", e.dp1 !== null && e.dp1.n.sequence === 176 && e.p5Summary !== null && e.p5Summary.workloads === 88 && e.p5Summary.allCorrect);
check("88 measured workloads, 42 unseen; learning charged once in full", e.n.sequence === 88 && e.n.unseen === 42 && Math.abs(e.learning.create - p1.learning.total) < 1e-12);
check("ledger and audit chains verify", e.ledgerOk && e.auditOk);
check("enterprise: 24 packets, both arms on each, tamper probes recorded", fx.pe.runs.length === 48 && fx.pe3.runs.length === 48 && fx.pe.tamper.length === 6);

// 6. TDD
const tdd = spawnSync("npx", ["--yes", "tsx@4", "--tsconfig", "./tsconfig.json", "scripts/trc1e/check-trc1-acvr2e-tdd.ts"], { cwd: root, encoding: "utf8" });
check("TDD guarantees pass", tdd.status === 0 && /31 passed, 0 failed/.test(tdd.stdout), tdd.stdout.slice(-300));

// 7. Page data, labels, wording, types
const [vf, vp, vr, vb] = eViewInputs();
check("page data regenerates byte-identically from the fixtures", existsSync(join(root, E_VIEW_PATH)) && read(E_VIEW_PATH) === eViewFile(vf, vp, vr, vb));
const comp = read("src/components/capability/TetrahedralACVR2ESection.tsx");
check("labels: 4D-SCP STUB, needs real board, acquisition gate LOCKED (0 of 5), CPU only; prior results shown first; enterprise labelled a repo Workbench task", ["4D-SCP STUB", "needs real board", "LOCKED (0 of 5)", "CPU only", "Prior results (permanent history)", "a repo Workbench task (not a customer or production workload)"].every((s) => comp.includes(s)) && comp.indexOf("data-acvr2e-prior") < comp.indexOf("data-acvr2e-headline"));
check("pipeline links back into Commercial Entry, Workspace A, Workbench B, Proof, Acceptance, Paid conversion", ['href="/"', 'href="/workspace"', 'href="/workbench"', 'href="/workbench/proof"', 'href="/workbench/acceptance"', 'href="/workbench/convert"'].every((s) => comp.includes(s)));
const textFiles = TRC1E_PATHS.filter((rel) => /\.(ts|tsx)$/.test(rel) && !rel.endsWith("taken-e.ts") && existsSync(join(root, rel)));
const wordingRe = new RegExp(["\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
const wording = textFiles.filter((rel) => wordingRe.test(read(rel).replace(/Global Mis\w+/g, "").replace(/mis\w+\|roe/gi, "")));
check("wording: no forbidden tier word and no clinical-sounding word stem in Amendment E text", wording.length === 0, wording.join(", "));
const codeLines = (rel: string) => read(rel).split("\n").filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l)).map((l) => l.replace(/"(?:[^"\\]|\\.)*"/g, '""'));
const ANY_WORD = ["a", "n", "y"].join("");
const ANY_RE = new RegExp(`:\\s*${ANY_WORD}\\b|as ${ANY_WORD}\\b|<${ANY_WORD}>`);
const anyUse = textFiles.filter((rel) => codeLines(rel).some((l) => ANY_RE.test(l)));
check("no explicit any in Amendment E files", anyUse.length === 0, anyUse.join(", "));

console.log(`check:trc1-acvr2e ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
