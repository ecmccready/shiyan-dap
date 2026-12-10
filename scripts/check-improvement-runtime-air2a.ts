/**
 * check:improvement-runtime-air2a — AIR-2A, Amendment A to AIR-2 (Cross-Environment Transfer, capacity-calibrated).
 * Proves from the committed raw fixtures (timings are NOT re-measured): seal -> P1 -> P2 commit order and sealed code
 * unchanged since the seal; AIR-2 (sealed code, fixtures and post-run files, including its NOT MET), AIR-1 and AIR-1A
 * byte-identical (history); the shortfall analysis recomputes from AIR-2's committed results; protected paths untouched; every
 * changed file listed; edits additive; seeds fresh; workload sizes new; held-out inputs fresh; outputs bit-exact against
 * references recomputed here; contracts re-derive and are identical in both environments (G1); every transfer decision
 * re-derives from the stored import, the reuse conditions C1-C5 and the capacity calibration K, every probe passed (G2); every outcome verified (G3); each
 * environment's own costs recompute from its own phases and N, environment evidence per process (G4); the durable files
 * load, the source import re-derives, the journal chain recomputes; J, the CIs and the verdict recompute (G5); the page
 * data regenerates; the boundaries hold.
 * Run: npm run check:improvement-runtime-air2a   (add --quick to recompute references for a 1-in-10 sample of rounds)
 */
import { execFileSync, execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { prepareJobsAR5 } from "../src/lib/capability/engine/agent-runtime/demo-ar5";
import type { JobParamsAR5 } from "../src/lib/capability/engine/agent-runtime/kernels-ar5";
import { loadDurableAIR1, type RunRecordAIR1 } from "../src/lib/capability/engine/improvement-runtime/durable-air1";
import { adapterCodeSha256AIR1, instanceKeyAIR1 } from "../src/lib/capability/engine/improvement-runtime/runtime-air1";
import { DEV_SPECS_AIR1, HELDOUT_SPECS_AIR1, jobsAIR1 } from "../src/lib/capability/engine/improvement-runtime/protocol-air1";
import { DEV_SPECS_AIR1A, HELDOUT_SPECS_AIR1A } from "../src/lib/capability/engine/improvement-runtime/protocol-air1a";
import { DEV_SPECS_AIR2, HELDOUT_SPECS_AIR2 } from "../src/lib/capability/engine/improvement-runtime/protocol-air2";
import { computeAdapterAIR1, determinantsAIR1 } from "../src/lib/capability/engine/improvement-runtime/compute-adapter-air1";
import { journalHashAIR1A } from "../src/lib/capability/engine/improvement-runtime/runtime-air1a";
import {
  AIR2A_DURABLE_FINAL_PATH, AIR2A_DURABLE_P1_PATH, AIR2A_FIXTURE_PATH, AIR2A_P1_PATH, AIR2A_PREREG_PATH, BOOTSTRAP_SEEDS_AIR2A, DEV_SPECS_AIR2A, HELDOUT_SPECS_AIR2A, PROBE_SEEDS_AIR2A,
  SCOPE_AIR2A, SOURCE_DURABLE_PATH_AIR2A, TAKEN_NUMBERS_AIR2A, isUnseenSpecAIR2A, suiteAIR2A,
} from "../src/lib/capability/engine/improvement-runtime/protocol-air2a";
import { BACKEND_A_AIR2A, BACKEND_B_AIR2A, costOfPhasesAIR2A, workersFor } from "../src/lib/capability/engine/improvement-runtime/backend-air2a";
import { calibrateAIR2A, importSourceAIR2A, transferTableAIR2A, type EnvKeyAIR2A, type RunningAdapterAIR2A, type SourceImportAIR2A } from "../src/lib/capability/engine/improvement-runtime/transfer-air2a";
import { neutralContractAIR2A, type TrialAIR2A } from "../src/lib/capability/engine/improvement-runtime/runtime-air2a";
import { evaluateAIR2A, rederiveTransferAIR2A, type EvaluationAIR2A, type P1RawAIR2A, type P2ARawAIR2A, type P2BRawAIR2A, type P3RawAIR2A } from "../src/lib/capability/engine/improvement-runtime/evaluate-air2a";
import { BASE_COMMIT_AIR2A, IMMUTABLE_REFERENCES_AIR2A, SEALED_FILES_AIR2A, cellMembershipAIR2A, preregistrationCoreAIR2A } from "../src/lib/capability/engine/improvement-runtime/prereg-air2a";
import { AIR2_FINAL_HEAD_AIR2A, AIR2A_P1_COMMIT, AIR2A_P2_COMMIT, AIR2A_SEAL_COMMIT, POST_RUN_NOTES_AIR2A } from "../src/lib/capability/engine/improvement-runtime/commits-air2a";
import { AIR2A_VIEW_PATH, air2aViewFile, viewAIR2A } from "../src/lib/capability/engine/improvement-runtime/view-air2a";
import { AIR1_PATHS } from "./improvement-runtime-v1-paths";
import { AIR1A_PATHS } from "./improvement-runtime-v1a-paths";
import { AIR2_PATHS } from "./improvement-runtime-air2-paths";
import { AIR2A_EDITED_FILES, AIR2A_GUARD_EDITS, AIR2A_PATHS } from "./improvement-runtime-air2a-paths";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 30 });
const quick = process.argv.includes("--quick");
let failed = 0;
let passed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 600)}` : ""}`); }
}
const isAncestor = (a: string, b: string) => { try { git("merge-base", "--is-ancestor", a, b); return true; } catch { return false; } };
const addedIn = (rel: string) => git("log", "--diff-filter=A", "--format=%H", "--", rel).trim().split("\n").filter(Boolean).pop() ?? "";
const lastTouch = (rel: string) => git("log", "-1", "--format=%H", "--", rel).trim();

type Launch = { exitCode: number | null; childAliveAfterExit: boolean; tmpRemoved: boolean; envKeys: readonly string[]; command: readonly string[] };
type EnvFp = { sha256: string; fields: Record<string, unknown> };
type P1Fix = P1RawAIR2A & { preregistrationHash: string; seal_commit: string; launch: Launch; references: Record<string, string>; envFingerprint: EnvFp; envKey: EnvKeyAIR2A; durable_snapshot: { path: string; sha256: string }; freeze: P1RawAIR2A["freeze"] & { transferRows: unknown[]; fileSha256: string } };
type P2Fix = { preregistrationHash: string; seal_commit: string; p1_commit: string; launches: { p2b: Launch; p2a: Launch; p3: Launch }; p2b: P2BRawAIR2A & { references: Record<string, string>; envFingerprint: EnvFp }; p2a: P2ARawAIR2A & { references: Record<string, string>; envFingerprint: EnvFp }; p3: P3RawAIR2A; evaluation: EvaluationAIR2A; durable_final: { path: string; sha256: string } };

// ---------------------------------------------------------------- preregistration, seal, commit order
const preText = read(AIR2A_PREREG_PATH);
const pre = JSON.parse(preText) as Record<string, unknown> & { preregistrationHash: string };
{
  const { preregistrationHash: h, ...body } = pre;
  check("the preregistration re-hashes to its preregistrationHash", seal(body, "preregistrationHash").hash === h, h);
  const core = preregistrationCoreAIR2A(root) as Record<string, unknown>;
  const diff = Object.keys(core).filter((k) => stableJson(core[k]) !== stableJson(pre[k]));
  check(`every preregistered field recomputes from the code (sealed files, AIR-1/AIR-1A history pins and reference pins included): ${Object.keys(core).length} fields`, diff.length === 0, diff.join(", "));
}
const hash = pre.preregistrationHash;
const head = git("rev-parse", "HEAD").trim();
check("seal commit's parent is the base (AIR-2's page/check commit f4e5dce2, after AIR-2's sealed P2 result)", git("rev-parse", `${AIR2A_SEAL_COMMIT}^`).trim() === BASE_COMMIT_AIR2A);
check("the preregistration was added in the seal commit and is unchanged since", addedIn(AIR2A_PREREG_PATH) === AIR2A_SEAL_COMMIT && git("show", `${AIR2A_SEAL_COMMIT}:${AIR2A_PREREG_PATH}`) === preText);
check("every sealed file is byte-identical to the seal commit", SEALED_FILES_AIR2A.every((rel) => git("show", `${AIR2A_SEAL_COMMIT}:${rel}`) === read(rel)), SEALED_FILES_AIR2A.filter((rel) => git("show", `${AIR2A_SEAL_COMMIT}:${rel}`) !== read(rel)).join(", "));
check("commit order: seal -> P1 -> P2 on this branch (P1 fixture added in the P1 commit, the evaluation in the P2 commit)", git("rev-parse", `${AIR2A_P1_COMMIT}^`).trim() === AIR2A_SEAL_COMMIT && isAncestor(AIR2A_P1_COMMIT, AIR2A_P2_COMMIT) && isAncestor(AIR2A_P2_COMMIT, head) && addedIn(AIR2A_P1_PATH) === AIR2A_P1_COMMIT && addedIn(AIR2A_DURABLE_P1_PATH) === AIR2A_P1_COMMIT && addedIn(AIR2A_FIXTURE_PATH) === AIR2A_P2_COMMIT && addedIn(AIR2A_DURABLE_FINAL_PATH) === AIR2A_P2_COMMIT);
check("the four AIR-2A fixtures are unchanged since they were committed", [AIR2A_P1_PATH, AIR2A_DURABLE_P1_PATH].every((r) => lastTouch(r) === AIR2A_P1_COMMIT && git("show", `${AIR2A_P1_COMMIT}:${r}`) === read(r)) && [AIR2A_FIXTURE_PATH, AIR2A_DURABLE_FINAL_PATH].every((r) => lastTouch(r) === AIR2A_P2_COMMIT && git("show", `${AIR2A_P2_COMMIT}:${r}`) === read(r)));

const p1 = JSON.parse(read(AIR2A_P1_PATH)) as P1Fix;
const p2 = JSON.parse(read(AIR2A_FIXTURE_PATH)) as P2Fix;
check("both fixtures carry the preregistration hash and the seal commit; P2 names the P1 commit", p1.preregistrationHash === hash && p2.preregistrationHash === hash && p1.seal_commit === AIR2A_SEAL_COMMIT && p2.seal_commit === AIR2A_SEAL_COMMIT && p2.p1_commit === AIR2A_P1_COMMIT);
const launches = [p1.launch, p2.launches.p2b, p2.launches.p2a, p2.launches.p3];
check("four fresh child processes (P1, P2-B, P2-A, P3): exit 0, no child alive after exit, temp dirs removed, cleared environment", launches.every((l) => l.exitCode === 0 && l.childAliveAfterExit === false && l.tmpRemoved === true && l.envKeys.every((k) => ["PATH", "HOME", "TMPDIR", "TSX_TSCONFIG_PATH", "AIR2A_PREREG_HASH"].includes(k))), JSON.stringify(launches.map((l) => [l.exitCode, l.envKeys])));
check("Environment B processes were launched under taskset -c 0-3 and Environment A's without an affinity mask", [p1.launch, p2.launches.p2b, p2.launches.p3].every((l) => l.command.slice(0, 3).join(" ") === "taskset -c 0-3") && !p2.launches.p2a.command.includes("taskset"), JSON.stringify(launches.map((l) => l.command.slice(0, 3))));

// ---------------------------------------------------------------- history, scope, protected paths
check("AIR-2's final head is an ancestor of this branch", isAncestor(AIR2_FINAL_HEAD_AIR2A, head));
const air2Changed = [...AIR2_PATHS].filter((rel) => { try { return git("show", `${AIR2_FINAL_HEAD_AIR2A}:${rel}`) !== read(rel); } catch { return existsSync(join(root, rel)); } });
check(`AIR-2 is unchanged history: all ${AIR2_PATHS.length} AIR-2 files (sealed code, fixtures, post-run files, its check) byte-identical to AIR-2's final head`, air2Changed.length === 0, air2Changed.join(", "));
const orig = (JSON.parse(read("fixtures/capability/air-2.json")) as { evaluation: EvaluationAIR2A }).evaluation;
check(`AIR-2's sealed result is still on record unchanged: ${orig.verdict}, relative ${(orig.envB.relative * 100).toFixed(2)}% < ${(orig.envB.margin * 100).toFixed(0)}%, CI entirely above zero ${orig.envB.ciEntirelyPositive}`, orig.verdict === "NOT MET" && (orig.envB.relative * 100).toFixed(2) === "4.50" && orig.envB.margin === 0.05 && orig.envB.ciEntirelyPositive === true);
const air1Changed = [...AIR1_PATHS].filter((rel) => existsSync(join(root, rel)) && git("show", `${BASE_COMMIT_AIR2A}:${rel}`) !== read(rel));
check(`AIR-1 is unchanged history: all ${AIR1_PATHS.length} AIR-1 files byte-identical to the base`, air1Changed.length === 0, air1Changed.join(", "));
const air1aChanged = [...AIR1A_PATHS].filter((rel) => git("show", `${BASE_COMMIT_AIR2A}:${rel}`) !== read(rel));
check(`AIR-1A is unchanged history: all ${AIR1A_PATHS.length} AIR-1A files byte-identical to the base`, air1aChanged.length === 0, air1aChanged.join(", "));
const refChanged = IMMUTABLE_REFERENCES_AIR2A.filter((rel) => git("show", `${BASE_COMMIT_AIR2A}:${rel}`) !== read(rel));
check(`all ${IMMUTABLE_REFERENCES_AIR2A.length} pinned references byte-identical to the base`, refChanged.length === 0, refChanged.join(", "));
const changed = git("diff", "--name-only", AIR2_FINAL_HEAD_AIR2A, "HEAD").trim().split("\n").filter(Boolean);
const working = git("status", "--porcelain").split("\n").filter(Boolean).map((l) => l.slice(3)).filter((p) => p !== "tsconfig.tsbuildinfo" && p !== "node_modules");
const allowed = new Set([...AIR2A_PATHS, ...AIR2A_EDITED_FILES, ...AIR2A_GUARD_EDITS]);
const unlisted = [...new Set([...changed, ...working])].filter((p) => !allowed.has(p));
check(`every changed file (${changed.length} vs AIR-2's final head) is a listed AIR-2A file, a listed additive edit or a listed guard edit`, unlisted.length === 0, unlisted.join(", "));
const protectedPaths = ["src/lib/level4", "hw/scp4d/rtl", "README.md", "LICENSE", "LICENSE.md", "NOTICE"];
const touchedProtected = [...changed, ...working].filter((p) => protectedPaths.some((q) => p === q || p.startsWith(`${q}/`)) || /roe|misdiagnos|global-snapshot|\/global\/|licen[cs]e/i.test(p) || (/^fixtures\//.test(p) && !/^fixtures\/capability\/air-2a(-prereg|-p1|-durable-p1|-durable-final)?\.json$/.test(p)));
check("no protected path touched (level4, Global Misdiagnosis, ROE, hw/scp4d/rtl, README, licensing, frozen fixtures)", touchedProtected.length === 0, touchedProtected.join(", "));
const removedLines = (rel: string) => git("diff", "--unified=0", AIR2_FINAL_HEAD_AIR2A, "--", rel).split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"));
const addedLines = (rel: string) => git("diff", "--unified=0", AIR2_FINAL_HEAD_AIR2A, "--", rel).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
const nonAdditive = [...AIR2A_EDITED_FILES, ...AIR2A_GUARD_EDITS].filter((rel) => removedLines(rel).length > 0);
check("edits of existing files are additive only (no removed or changed line)", nonAdditive.length === 0, nonAdditive.join(", "));
const pageAdds = addedLines("src/app/workbench/workspace/page.tsx");
const pageNow = read("src/app/workbench/workspace/page.tsx");
check("the Workspace page gains exactly 2 lines (import + <CrossEnvironmentTransferAmendmentA /> after AIR-2's section); nothing removed or moved", pageAdds.length === 2 && pageAdds[0] === '+import CrossEnvironmentTransferAmendmentA from "@/components/capability/CrossEnvironmentTransferAmendmentA";' && pageAdds[1]!.replace(/^\+\s*/, "") === "<CrossEnvironmentTransferAmendmentA />" && pageNow.indexOf("<CrossEnvironmentTransfer />") >= 0 && pageNow.indexOf("<CrossEnvironmentTransfer />") < pageNow.indexOf("<CrossEnvironmentTransferAmendmentA />"), pageAdds.join(" | "));
const pkgAdds = addedLines("package.json");
check("package.json gains only the three AIR-2A scripts", pkgAdds.length === 3 && pkgAdds.every((l) => /"(improvement-runtime:air2a|improvement-runtime:air2a:view|check:improvement-runtime-air2a)":/.test(l)), pkgAdds.join(" | "));

// ---------------------------------------------------------------- wording and labels
const textFiles = AIR2A_PATHS.filter((p) => !p.endsWith(".json") && p !== "scripts/check-improvement-runtime-air2a.ts" && existsSync(join(root, p)));
const wordingHits = textFiles.flatMap((p) => read(p).split("\n").map((line, i) => ({ p, i, line }))).filter(({ line }) => /\b[Ll]ayers?\b/.test(line) || /\b(PHI|patient|diagnos)/i.test(line.replace(/No PHI\. No clinical claims\./g, "").replace(/no PHI/gi, "")));
check("no 'Layer' wording, no PHI and no clinical wording in AIR-2A files", wordingHits.length === 0, wordingHits.slice(0, 5).map((h) => `${h.p}:${h.i + 1}`).join(", "));
const comp = read("src/components/capability/CrossEnvironmentTransferAmendmentA.tsx");
const labels = ["4D-SCP STUB", "Power: needs real board", "Acquisition gate: LOCKED (0 of 5)", "no GPU, FPGA or ASIC", "Price is a declared proxy, not a market price", "energy proxy, not measured power", "Not a customer-facing product"];
check("the AIR-2A section carries the scope labels (4D-SCP STUB, needs real board, LOCKED 0 of 5, no accelerator, price proxy, energy proxy)", labels.every((l) => comp.includes(l)) && SCOPE_AIR2A.some((s) => s.includes("4D-SCP STUB")), labels.filter((l) => !comp.includes(l)).join(", "));
const links = ['href="/"', 'href="/workspace"', 'href="/workbench"', 'href="/workbench/proof"', 'href="/workbench/acceptance"', 'href="/workbench/convert"'];
check("the AIR-2A section links back into the pipeline (Commercial Entry, Workspace A, Workbench B, proof, acceptance, paid conversion)", links.every((l) => comp.includes(l)));
const view = air2aViewFile(read(AIR2A_FIXTURE_PATH), read(AIR2A_P1_PATH), preText, read("fixtures/capability/air-2.json"));
check("the AIR-2A section shows AIR-2's original NOT MET and its shortfall next to the amendment result", comp.includes("data-air2a-original") && comp.includes("v.original.verdict") && comp.includes("v.original.shortfallPctPoints") && view.includes('"milestone": "AIR-2"') && view.includes('"shortfallPctPoints": 0.5'));
check("the page data regenerates byte-identically from the committed fixtures", read(AIR2A_VIEW_PATH) === view);
check("post-run notes have no placeholder left and the commit pins are real commits", POST_RUN_NOTES_AIR2A.every((n) => !/__[A-Z0-9]+__/.test(n.note)) && !POST_RUN_NOTES_AIR2A.some((n) => n.note === "PENDING") && [AIR2A_SEAL_COMMIT, AIR2A_P1_COMMIT, AIR2A_P2_COMMIT, AIR2_FINAL_HEAD_AIR2A].every((c) => /^[0-9a-f]{40}$/.test(c)));

// ---------------------------------------------------------------- seeds and sizes
const run = suiteAIR2A("run");
const ours = [...run.dev, ...run.held, run.orderSeed, ...BOOTSTRAP_SEEDS_AIR2A, ...PROBE_SEEDS_AIR2A];
const taken = new Set(TAKEN_NUMBERS_AIR2A);
const SEED_RE = "323[4-8][0-9]{4}";
const histHits = new Set(execSync(`git log ${BASE_COMMIT_AIR2A} -p --format= -G '${SEED_RE}' | grep -oE '${SEED_RE}' | sort -u || true`, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, shell: "/bin/bash" }).split("\n").filter(Boolean).map(Number));
const notTaken = [...histHits].filter((n) => !taken.has(n));
check(`seeds: ${run.dev.length} development (3234), ${run.held.length} held-out (3235), order + ${BOOTSTRAP_SEEDS_AIR2A.length} bootstrap + ${PROBE_SEEDS_AIR2A.length} probe (3236); all unique, none among the ${taken.size} 3234-3238 numbers already in the repository history at the base (every such number declared), none equal to any number in that history`,
  new Set(ours).size === ours.length && run.dev.every((s) => /^3234/.test(String(s))) && run.held.every((s) => /^3235/.test(String(s))) && [run.orderSeed, ...BOOTSTRAP_SEEDS_AIR2A, ...PROBE_SEEDS_AIR2A].every((s) => /^3236/.test(String(s))) && ours.every((s) => !taken.has(s) && !histHits.has(s)) && notTaken.length === 0, notTaken.slice(0, 5).join(","));
const forbidden = /^(1406|1506|1853|2207|2311|2419|310[7-9]|32(0[4-9]|1\d|2\d|3[0-3]))/;
check("no seed uses a forbidden prefix (1406, 1506, 1853, 2207, 2311, 2419, 3107-3109, 3204-3233, the last including AIR-2's 3229-3232)", ours.every((s) => !forbidden.test(String(s))));
const priorParams = new Set<string>();
for (const f of git("ls-tree", "--name-only", BASE_COMMIT_AIR2A, "src/lib/capability/engine/agent-runtime/").split("\n").filter((x) => /suite-ar/.test(x))) {
  for (const m of git("show", `${BASE_COMMIT_AIR2A}:${f}`).matchAll(/params: (\{[^}]*\})/g)) priorParams.add(stableJson(Function(`return (${m[1]})`)() as unknown));
}
for (const s of [...DEV_SPECS_AIR1, ...HELDOUT_SPECS_AIR1, ...DEV_SPECS_AIR1A, ...HELDOUT_SPECS_AIR1A, ...DEV_SPECS_AIR2, ...HELDOUT_SPECS_AIR2]) priorParams.add(stableJson(s.params));
const reusedSizes = [...DEV_SPECS_AIR2A, ...HELDOUT_SPECS_AIR2A].filter((s) => priorParams.has(stableJson(s.params)));
check(`every measured AIR-2A workload size is new (the pre-seal smoke suites are not measured and are not included): none of the ${DEV_SPECS_AIR2A.length + HELDOUT_SPECS_AIR2A.length} sizes occurs among the ${priorParams.size} earlier AR suite, AIR-1, AIR-1A and AIR-2 sizes`, reusedSizes.length === 0 && priorParams.size > 30, reusedSizes.map((s) => s.id).join(","));
const fpOf = (j: { params: JobParamsAR5; seeds: readonly [number, number] }) => computeAdapterAIR1.fingerprintOf(j.params as never, determinantsAIR1(j.params as never, j.seeds as never));
const devFp = new Set<string>();
for (let r = 0; r <= run.devRounds; r += 1) for (const j of jobsAIR1(run, "development", r)) devFp.add(fpOf(j));
const heldFp: string[] = [];
for (let r = 0; r <= run.heldRounds; r += 1) for (const j of jobsAIR1(run, "held-out", r)) heldFp.push(fpOf(j));
check(`every held-out input is fresh: ${heldFp.length} held-out instances, all distinct by input fingerprint, none equal to a development instance`, new Set(heldFp).size === heldFp.length && heldFp.every((x) => !devFp.has(x)));
const membership = cellMembershipAIR2A();
const sourceImport = importSourceAIR2A(root);
const sourceKeys = new Set(sourceImport.cells.map((c) => c.key));
check(`cell membership: all ${membership.development.length} development and ${membership.heldOut.length - membership.heldOut.filter((m) => m.unseen).length} seen held-out workloads match an Environment A cell; the ${membership.heldOut.filter((m) => m.unseen).length} unseen ones match none`, membership.development.every((m) => sourceKeys.has(m.key)) && membership.heldOut.every((m) => sourceKeys.has(m.key) !== m.unseen) && HELDOUT_SPECS_AIR2A.filter((s) => isUnseenSpecAIR2A(s.id)).length === 4);

// ---------------------------------------------------------------- references, outputs, contracts (G1)
const codeSha = adapterCodeSha256AIR1(root);
const refs: Record<string, string> = {}; const contracts: Record<string, string> = {};
const sample = (r: number) => !quick || r % 10 === 0;
for (const [segment, rounds] of [["development", run.devRounds], ["held-out", run.heldRounds]] as const) {
  for (let r = 0; r <= rounds; r += 1) {
    if (!sample(r)) continue;
    for (const p of prepareJobsAR5(jobsAIR1(run, segment, r))) {
      const key = instanceKeyAIR1(segment, r, p.job.id);
      refs[key] = p.referenceSha256;
      contracts[key] = neutralContractAIR2A(p.job, p, segment, r, hash, codeSha).sha256;
    }
  }
}
const refKeys = Object.keys(refs);
const refMismatch = refKeys.filter((k) => (k.startsWith("development") ? p1.references[k] : p2.p2b.references[k]) !== refs[k] || (k.startsWith("held-out") && p2.p2a.references[k] !== refs[k]));
check(`references recomputed here for ${refKeys.length} instances${quick ? " (quick sample)" : ""} equal those recorded by every process`, refMismatch.length === 0 && refKeys.length > 0, refMismatch.slice(0, 5).join(", "));
const allTrials: TrialAIR2A[] = [...p1.trials, ...p2.p2b.trials, ...p2.p2a.trials];
const badOut = allTrials.filter((t) => refs[t.instance] !== undefined && (t.outputSha256 !== refs[t.instance] || !t.verified || !t.ok));
check(`G3: every checked trial's output is bit-exact against the recomputed reference and verified (${allTrials.filter((t) => refs[t.instance] !== undefined).length} trials)`, badOut.length === 0, badOut.slice(0, 5).map((t) => `${t.proc} ${t.instance} ${t.arm}`).join(", "));
check(`G3: all ${allTrials.length} non-probe trials verified, none failed`, allTrials.every((t) => t.verified && t.ok));
const cMismatch = Object.keys(contracts).filter((k) => (k.startsWith("development") ? p1.contracts[k] : p2.p2b.contracts[k]) !== contracts[k] || (k.startsWith("held-out") && p2.p2a.contracts[k] !== contracts[k]));
check(`G1: environment-neutral contracts re-derive for ${Object.keys(contracts).length} instances and are identical in Environment A and Environment B`, cMismatch.length === 0, cMismatch.slice(0, 5).join(", "));

// ---------------------------------------------------------------- costs (G4)
const costBad = allTrials.filter((t) => Math.abs(costOfPhasesAIR2A(t.env === "A" ? BACKEND_A_AIR2A : BACKEND_B_AIR2A, t.phases, t.held) - t.cost) > 1e-9 * Math.max(1, t.cost));
check("G4: every trial's cost recomputes from its own measured phases with its own environment's N (A: 8, B: 4)", costBad.length === 0, costBad.slice(0, 3).map((t) => t.instance).join(", "));
const wB = (s: string) => workersFor(s, 4); const wA = (s: string) => workersFor(s, 8);
const workerBad = allTrials.filter((t) => (t.env === "B" ? wB(t.strategy) : wA(t.strategy)) !== t.workers);
check("G4: every trial ran the worker count its own backend resolves (B: inline 0, w1 1, w4 2, w8 4; A: 0, 1, 4, 8)", workerBad.length === 0 && wB("w4") === 2 && wB("w8") === 4 && wA("w8") === 8, workerBad.slice(0, 3).map((t) => `${t.instance} ${t.strategy} ${t.workers}`).join(", "));
const fpA = p2.p2a.envFingerprint; const fpB = p2.p2b.envFingerprint;
check("each environment has its own fingerprint: affinity 0-3 / availableParallelism 4 in B (P1, P2-B, P3), 0-7 / 8 in A; the two fingerprints differ", fpA.sha256 !== fpB.sha256 && fpB.fields.cpusAllowedList === "0-3" && fpB.fields.availableParallelism === 4 && fpA.fields.cpusAllowedList === "0-7" && fpA.fields.availableParallelism === 8 && p1.envFingerprint.sha256 === fpB.sha256 && fpB.fields.backend === BACKEND_B_AIR2A.id && fpA.fields.backend === BACKEND_A_AIR2A.id);

// ---------------------------------------------------------------- transfer (G2), durable files, journal
const p1DurableText = read(AIR2A_DURABLE_P1_PATH);
check("the P1 durable snapshot's sha256 equals the one recorded in the P1 fixture", sha256Text(p1DurableText) === p1.durable_snapshot.sha256 && p1.freeze.fileSha256 === p1.durable_snapshot.sha256);
const p1Load = loadDurableAIR1(join(root, AIR2A_DURABLE_P1_PATH), { preregistrationHash: hash, fingerprintSha256: (JSON.parse(p1DurableText) as { fingerprint: { sha256: string } }).fingerprint.sha256, requireFrozen: true });
check("the P1 durable snapshot loads with no rejection and holds the frozen knowledge", p1Load.accepted && p1Load.rejections.length === 0 && p1Load.knowledge?.sha256 === p1.freeze.knowledgeSha256);
check(`the source import re-derives now: Environment A's committed knowledge (${SOURCE_DURABLE_PATH_AIR2A}) accepted, digest equal to the stored import`, sourceImport.accepted && sourceImport.digest === p1.import.digest && p2.p2b.storedImport?.digest === p1.import.digest);
const ev = p1Load.knowledge?.defaultEvidence as unknown as { transfer: { import: SourceImportAIR2A; envKey: EnvKeyAIR2A; running: RunningAdapterAIR2A; table: { sha256: string } } };
const table = transferTableAIR2A(HELDOUT_SPECS_AIR2A, ev.transfer.import, ev.transfer.running, { backend: BACKEND_B_AIR2A, env: ev.transfer.envKey }, p1.freeze.defaultStrategy);
check("the transfer table re-derives from the stored import to the frozen sha256", table.sha256 === p1.freeze.transferTableSha256 && table.sha256 === ev.transfer.table.sha256);
const kBad = table.rows.filter((row) => row.action === "TRANSFER" && (row.K !== true || row.strategy !== calibrateAIR2A(ev.transfer.import, row.cellKey ?? "", row.sourceStrategy ?? "", BACKEND_B_AIR2A).chosen));
check(`K: every TRANSFER row of the frozen table (${table.rows.filter((row) => row.action === "TRANSFER").length}) satisfied the capacity calibration and runs the calibrated choice re-derived here from the stored import and Environment B's declared descriptor alone (${table.rows.filter((row) => row.calibrated).length} differ from the Environment A label)`, kBad.length === 0, kBad.map((row) => row.job).join(", "));
const heldParams = Object.fromEntries(HELDOUT_SPECS_AIR2A.map((s) => [s.id, s.params])) as Record<string, JobParamsAR5>;
const rd = rederiveTransferAIR2A(heldParams, p2.p2b.storedImport, p2.p2b.running, p2.p2b.envKey, p2.p2b.load.defaultStrategy);
const tBad = p2.p2b.trials.filter((t) => t.arm === "transfer").filter((t) => rd[t.job]?.action !== t.decision?.action || rd[t.job]?.strategy !== t.strategy);
check(`G2: every transferred-arm decision (${p2.p2b.trials.filter((t) => t.arm === "transfer").length} trials) re-derives from the stored import, the reuse conditions C1-C5 and the capacity calibration K`, tBad.length === 0, tBad.slice(0, 3).map((t) => t.instance).join(", "));
const unseenTransfers = p2.p2b.trials.filter((t) => t.arm === "transfer" && isUnseenSpecAIR2A(t.job) && t.decision?.action !== "REFUSE");
check("G2: no unseen workload was transferred (every unseen one refused and ran Environment B's default)", unseenTransfers.length === 0 && p2.p2b.trials.filter((t) => t.arm === "transfer" && isUnseenSpecAIR2A(t.job)).every((t) => t.strategy === p2.p2b.load.defaultStrategy));
const probes = p2.p2b.probes;
check(`G2/G3/R probes: ${probes.filter((p) => p.pass).length} of ${probes.length} pass (${probes.filter((p) => p.gate === "G2").length} G2, ${probes.filter((p) => p.gate === "G3").length} G3, ${probes.filter((p) => p.gate === "R").length} R)`, probes.length === 28 && probes.every((p) => p.pass), probes.filter((p) => !p.pass).map((p) => p.id).join(", "));
const finalText = read(AIR2A_DURABLE_FINAL_PATH);
check("the final durable file's sha256 equals the one recorded in the P2 fixture", sha256Text(finalText) === p2.durable_final.sha256);
const finalLoad = loadDurableAIR1(join(root, AIR2A_DURABLE_FINAL_PATH), { preregistrationHash: hash, fingerprintSha256: (JSON.parse(finalText) as { fingerprint: { sha256: string } }).fingerprint.sha256, requireFrozen: true });
const heldRecords = finalLoad.records.slice(p1Load.records.length) as RunRecordAIR1[];
let chain = "genesis";
for (let r = 0; r <= run.heldRounds; r += 1) chain = journalHashAIR1A(chain, heldRecords.filter((x) => x.workload.round === r));
check(`the final durable file loads with no rejection, knowledge unchanged; the Environment B journal hash chain recomputes from its ${heldRecords.length} held-out records to the recorded head`, finalLoad.accepted && finalLoad.rejections.length === 0 && finalLoad.knowledge?.sha256 === p1.freeze.knowledgeSha256 && chain === p2.p2b.journal.head && p2.p2b.journal.ok && p2.p2a.journal.ok, `${chain.slice(0, 12)} vs ${p2.p2b.journal.head.slice(0, 12)}`);
check("P3 reproduced: two reloads identical, tables and the source import re-derived to the stored values", p2.p3.identicalLoads && p2.p3.loads.length === 2 && p2.p3.loads.every((l) => l.accepted && l.knowledgeSha256 === p1.freeze.knowledgeSha256 && l.transferSha256 === p2.p2b.tables.transferSha256 && l.reimportDigest === l.storedImportDigest));

// ---------------------------------------------------------------- evaluation (G5)
const acq = (JSON.parse(read("fixtures/capability/air-1a.json")) as { evaluation: { development: { learningOverhead: number }; exploration: { total: number } } }).evaluation;
const e = evaluateAIR2A({ p1, p2b: p2.p2b, p2a: p2.p2a, p3: p2.p3, heldJobIds: HELDOUT_SPECS_AIR2A.map((s) => s.id), devJobIds: DEV_SPECS_AIR2A.map((s) => s.id), heldParams, air1aAcquisitionCost: acq.development.learningOverhead + acq.exploration.total, durableProbesPass: true });
check("the whole evaluation (J per arm in both environments, all CIs, gates, verdict) recomputes from the raw fixtures", stableJson(e) === stableJson(p2.evaluation));
check(`verdict ${e.verdict} with gates ${JSON.stringify(e.gates)} is the one the page shows`, viewAIR2A(read(AIR2A_FIXTURE_PATH), read(AIR2A_P1_PATH), preText, read("fixtures/capability/air-2.json")).verdict === e.verdict && stableJson(viewAIR2A(read(AIR2A_FIXTURE_PATH), read(AIR2A_P1_PATH), preText, read("fixtures/capability/air-2.json")).gates) === stableJson(e.gates));
check("the baseline was selected on Environment B development data only and is the default every refusal ran", e.reliability.baselineConsistent === true && e.baseline === p1.freeze.defaultStrategy);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
