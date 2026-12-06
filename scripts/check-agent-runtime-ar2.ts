/**
 * check:agent-runtime-ar2 — AR-2, Autonomous Agent Intelligence, building on AR-1.
 * Proves the preregistration was sealed and committed before the run, that the committed fixture is reproduced byte for
 * byte from the exact sealed tree, that the verdict follows from the recorded numbers under the pre-registered rule,
 * that the ledger reconciles, and that AR-1, V0-V1.4, Level 4, and the pipeline surfaces are untouched.
 * Run: npm run check:agent-runtime-ar2
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { AMENDMENTS_AR2, AR2_RUN_COMMIT, AR2_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/amendment-ar2";
import { AR2_FIXTURE_PATH, AR2_PREREG_PATH, SEALED_FILES_AR2 } from "../src/lib/capability/engine/agent-runtime/demo-ar2";
import { FAMILIES_AR2, FRESH_SEEDS_AR2, SEED_BASE_AR2, SEED_STEP_AR2, symbolicPlanAR2 } from "../src/lib/capability/engine/agent-runtime/suite-ar2";
import { AR2_VIEW_PATH, ar2ViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar2";
import { seal, sha256Text } from "../src/lib/capability/engine/hash";
import { FAMILIES_V14, symbolicPlanV14 } from "../src/lib/capability/engine/virtual-silicon/suite-v14";
import { AR1_PATHS, AR1_ROUTE } from "./agent-runtime-paths";
import { AR2_PATHS } from "./agent-runtime-ar2-paths";
import { replaySealedTree, sealedState } from "./agent-runtime-ar2-replay";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
/** Current main when AR-2 branched: the AR-1 merge (#97). */
const AR2_BASE = "001720bd1305f5219beff8d8efe17c89d091aa2d";
/** AR-2 complete on main (merge of #99). AR-2 scope and line-count rules cover AR2_BASE..AR2_END; agent-runtime AR-3 is checked by check:agent-runtime-ar3. */
const AR2_END = "77fc5797b08fb3a4ce1ee164c08e06beb945a13f";
const PAGE = AR1_ROUTE;
const SECTION = "src/components/capability/AgentRuntimeAR2Section.tsx";
let failures = 0;
let count = 0;
function check(name: string, ok: boolean, detail = "") {
  count += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` — ${detail}` : ""}`);
}
const diffLines = (from: string, rel: string, sign: "+" | "-") => git("diff", from, AR2_END, "--", rel).split("\n").filter((line) => line.startsWith(sign) && !line.startsWith(sign.repeat(3)));

type Entry = { actor: string; component: string; tag: string; totalOps: number; memoryOps: number; numerator: number };
type Sum = { totalOps: number; memoryOps: number; numerator: number };
type Ledger = { byComponent: (Sum & { component: string })[]; byActor: (Sum & { actor: string })[]; total: Sum };
type Block = { workload: string; action: string; fromRun: number; toRun: number; tasks: number; cells: number; bitExact: boolean; bitExactMatches: number; verifiedOutcomes: number; predicted: number; execution: number; withinBudget: boolean; executedBy: string;
  fault: { lostTasks: number; redoIdentical: boolean } | null; transitRejected: { rejections: number } | null; peerRecall: { rejections: number; hits: number; served: number } | null; learningAdmitted: boolean };
type FixedArm = { action: string; arm: string; bitExact: boolean; families: { workload: string; tasks: number; total: number; lostTasks: number; bitExact: boolean }[]; ledger: Ledger };
type Fixture = { verdict: string; fixture_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; policy_code_sha256: Record<string, string>; fresh_seeds: number[];
  blocks: Block[]; ledger: { adaptive: Ledger & { tally: Sum; entries: number; byTag: (Sum & { tag: string })[] }; fixed: FixedArm[] }; ledgerEntries: Entry[];
  probes: Record<string, { refused: boolean }>; repeatability: { identical: boolean }; evidence: { ok: boolean; v14: { matches: boolean }; ar1: { matches: boolean } };
  workloads: { id: string; tasks: number }[]; evaluation: { criteria: Record<string, boolean>; complete: boolean; primary: { adaptiveTotal: number; bestFixed: { total: number; action: string }; difference: number } };
  power: string; acquisition_gate: string; hardware_correspondence: string; customer_feedback_gate: boolean; customer_acquisition: string; phi: boolean; clinical_claims: boolean; level4_writes: boolean;
  scp_stub: { label: string; called: boolean; integrated: boolean } };
type Prereg = { preregistrationHash: string; policy: { code_sha256: Record<string, string> }; fresh_seeds: number[]; workloads: { id: string }[] };

const fixtureText = read(AR2_FIXTURE_PATH);
const preregText = read(AR2_PREREG_PATH);
const f = JSON.parse(fixtureText) as Fixture;
const p = JSON.parse(preregText) as Prereg;

// ---------------------------------------------------------------------------
// 1. Sealed before the run

const addedBy = (rel: string) => git("log", "--diff-filter=A", "--format=%H", "--", rel).trim().split("\n").filter(Boolean);
const preregAdds = addedBy(AR2_PREREG_PATH);
const fixtureAdds = addedBy(AR2_FIXTURE_PATH);
const isAncestor = (a: string, b: string) => { try { git("merge-base", "--is-ancestor", a, b); return true; } catch { return false; } };
check("the preregistration was added once, by the seal commit, and the fixture once, by the run commit",
  preregAdds.length === 1 && preregAdds[0] === AR2_SEAL_COMMIT && fixtureAdds.length === 1 && fixtureAdds[0] === AR2_RUN_COMMIT, `${preregAdds.join(",")} / ${fixtureAdds.join(",")}`);
check("the seal commit strictly precedes the run commit, and the seal commit contains no AR-2 fixture", (AR2_SEAL_COMMIT as string) !== AR2_RUN_COMMIT && isAncestor(AR2_SEAL_COMMIT, AR2_RUN_COMMIT) && isAncestor(AR2_BASE, AR2_SEAL_COMMIT)
  && !git("ls-tree", "-r", "--name-only", AR2_SEAL_COMMIT, "fixtures/capability").split("\n").includes(AR2_FIXTURE_PATH));
check("the preregistration is unchanged since the seal commit and the fixture since the run commit",
  git("diff", AR2_SEAL_COMMIT, "--", AR2_PREREG_PATH) === "" && git("diff", AR2_RUN_COMMIT, "--", AR2_FIXTURE_PATH) === "" && preregText === git("show", `${AR2_SEAL_COMMIT}:${AR2_PREREG_PATH}`));
const preregBody = JSON.parse(preregText) as Record<string, unknown>;
delete preregBody.preregistrationHash;
const resealedPrereg = seal(preregBody, "preregistrationHash");
const fixtureBody = JSON.parse(fixtureText) as Record<string, unknown>;
delete fixtureBody.fixture_sha256;
const resealedFixture = seal(fixtureBody, "fixture_sha256");
check("the preregistration hash and the fixture hash recompute, and the fixture cites the sealed preregistration",
  resealedPrereg.text === preregText && resealedPrereg.hash === p.preregistrationHash && resealedFixture.text === fixtureText && resealedFixture.hash === f.fixture_sha256
  && f.preregistrationHash === p.preregistrationHash && f.preregistration_file_sha256 === sha256Text(preregText));

// ---------------------------------------------------------------------------
// 2. The sealed code is the code that ran

const sealHashes = Object.fromEntries(SEALED_FILES_AR2.map((rel) => [rel, sha256Text(git("show", `${AR2_SEAL_COMMIT}:${rel}`))]));
check("the preregistration names the sealed files, and their bytes at the seal commit match its code hashes and the fixture's",
  Object.keys(p.policy.code_sha256).sort().join(",") === [...SEALED_FILES_AR2].sort().join(",") && SEALED_FILES_AR2.every((rel) => p.policy.code_sha256[rel] === sealHashes[rel] && f.policy_code_sha256[rel] === sealHashes[rel]));
check("the sealed files are unchanged at the run commit", SEALED_FILES_AR2.every((rel) => sha256Text(git("show", `${AR2_RUN_COMMIT}:${rel}`)) === sealHashes[rel]));
const state = sealedState(root);
check(`at HEAD the sealed files differ only by the ${AMENDMENTS_AR2.length} declared post-run amendment(s), each with identical emitted JavaScript`,
  state.ok && AMENDMENTS_AR2.every((item) => (SEALED_FILES_AR2 as readonly string[]).includes(item.file) && state.files.some((s) => s.file === item.file && !s.identical)) && state.files.filter((s) => !s.identical).every((s) => s.amendments.length > 0),
  state.files.filter((s) => !s.amendedTextMatches || !s.emittedIdentical).map((s) => s.file).join(", "));
const replayed = replaySealedTree(root);
check("replaying the exact sealed tree of the seal commit reproduces the committed fixture byte for byte", replayed === fixtureText);

// ---------------------------------------------------------------------------
// 3. Workloads, seeds, autonomy

const seedsNew = FRESH_SEEDS_AR2.length === 231 && FRESH_SEEDS_AR2.every((seed, k) => seed === SEED_BASE_AR2 + SEED_STEP_AR2 * k) && new Set(FRESH_SEEDS_AR2).size === FRESH_SEEDS_AR2.length
  && !FRESH_SEEDS_AR2.some((seed) => seed === 9 || seed === 13) && f.fresh_seeds.join(",") === FRESH_SEEDS_AR2.join(",") && p.fresh_seeds.join(",") === FRESH_SEEDS_AR2.join(",");
// Whole numbers only: digits inside a decimal fraction (place-and-route reports carry e.g. 0.18530273) are not seeds.
const baseHits = (() => { try { return git("grep", "-h", "-o", "-E", "(^|[^0-9.])1853[0-9]{4}([^0-9]|$)", AR2_BASE, "--", "."); } catch { return ""; } })().match(/1853[0-9]{4}/g) ?? ([] as string[]);
const collisions = FRESH_SEEDS_AR2.filter((seed) => baseHits.includes(String(seed)));
check("231 fresh seeds (18531001 + 12k): unique, no reserved seed, and no whole number 1853xxxx anywhere in the repository before AR-2", seedsNew && baseHits.length === 0 && collisions.length === 0, [...new Set(baseHits)].join(","));
const priorIds = new Set<string>([...FAMILIES_V14.map((item) => item.id)]);
for (const rel of git("ls-tree", "-r", "--name-only", AR2_BASE, "fixtures").split("\n").filter((rel) => rel.endsWith(".json"))) for (const m of git("show", `${AR2_BASE}:${rel}`).matchAll(/"(?:id|family|workload)":\s*"([^"]+)"/g)) priorIds.add(m[1]!);
const v14Plans = new Set(FAMILIES_V14.map((item) => JSON.stringify([symbolicPlanV14(item.id), item.shape])));
check("seven new workload families: no id used by any earlier fixture or V1.4 family, and no schedule equal to a V1.4 schedule",
  FAMILIES_AR2.length === 7 && FAMILIES_AR2.every((item) => !priorIds.has(item.id) && !v14Plans.has(JSON.stringify([symbolicPlanAR2(item.id), item.shape])))
  && p.workloads.map((item) => item.id).join(",") === FAMILIES_AR2.map((item) => item.id).join(","), FAMILIES_AR2.filter((item) => priorIds.has(item.id)).map((item) => item.id).join(","));
const kinds = new Set<string>(FAMILIES_AR2.map((item) => item.kind));
check("the mix includes reuse-friendly, L0-correct (level0), and state-change workloads", ["reuse", "level0", "state-change"].every((kind) => kinds.has(kind)), [...kinds].join(","));
const policySrc = read("src/lib/capability/engine/agent-runtime/policy-ar2.ts");
const runtimeSrc = read("src/lib/capability/engine/agent-runtime/runtime-ar2.ts");
const familyNames = [...FAMILIES_AR2.map((item) => item.id), ...FAMILIES_V14.map((item) => item.id)];
check("name-blind policy: decide sees only {plan, shape, profile}, names no family, imports no suite, and reads no frozen V1.4 choice",
  /export type Descriptor = \{ readonly plan: [^;]+; readonly shape: Shape; readonly profile: string \};/.test(policySrc)
  && /decide\(meter, evidence, learning, \{ plan: workload\.plan, shape: workload\.shape, profile: workload\.profile \}\)/.test(runtimeSrc) && (runtimeSrc.match(/decide\(/g) ?? []).length === 1
  && familyNames.every((name) => !policySrc.includes(`"${name}"`)) && !/suite-v1|suite-ar2|frozen|POLICY_V14|choices/i.test(policySrc.split("\n").filter((line) => line.startsWith("import")).join("\n")) && !/FROZEN_POLICY|frozenChoice/i.test(policySrc));

// ---------------------------------------------------------------------------
// 4. Verdict recomputed from the recorded numbers under the pre-registered rule

const sum = (items: Sum[]) => items.reduce((acc, item) => ({ totalOps: acc.totalOps + item.totalOps, memoryOps: acc.memoryOps + item.memoryOps, numerator: acc.numerator + item.numerator }), { totalOps: 0, memoryOps: 0, numerator: 0 });
const same = (a: Sum, b: Sum) => a.totalOps === b.totalOps && a.memoryOps === b.memoryOps && a.numerator === b.numerator;
const priced = (s: Sum) => s.numerator === s.totalOps + 2 * s.memoryOps;
const reconciles = (l: Ledger) => same(sum(l.byComponent), l.total) && same(sum(l.byActor), l.total) && priced(l.total) && l.byComponent.every(priced);
const a = f.ledger.adaptive;
const entrySum = sum(f.ledgerEntries);
const c5 = reconciles(a) && same(entrySum, a.total) && same(a.tally, a.total) && f.ledgerEntries.length === a.entries && f.ledgerEntries.every(priced)
  && a.byComponent.every((c) => same(sum(f.ledgerEntries.filter((e) => e.component === c.component)), c)) && same(sum(a.byTag), a.total) && f.ledger.fixed.every((arm) => reconciles(arm.ledger))
  && f.ledger.fixed.every((arm) => arm.families.reduce((s, item) => s + item.total, 0) === arm.ledger.total.numerator);
check("one ledger reconciles exactly: every entry priced as ops + 2 × memory ops, entries = components = actors = tags = total, for the adaptive and all three fixed arms", c5);
check("every adaptive ledger component is charged (dispatch, decision, learning, delegation, coordination, execution, verification, memory, fault recovery, refusal)",
  ["dispatch", "decision", "learning", "delegation", "coordination", "execution", "verification", "memory-write", "memory-read", "fault-recovery", "refusal"].every((c) => (a.byComponent.find((item) => item.component === c)?.numerator ?? 0) > 0));
let best = f.ledger.fixed[0]!;
for (const arm of f.ledger.fixed.slice(1)) if (arm.ledger.total.numerator < best.ledger.total.numerator) best = arm;
const c1 = a.total.numerator < best.ledger.total.numerator;
const c2 = f.blocks.every((b) => b.bitExact && b.verifiedOutcomes === b.tasks && b.bitExactMatches === b.cells) && f.ledger.fixed.every((arm) => arm.bitExact && arm.families.every((item) => item.bitExact));
const c3 = Object.keys(f.probes).length === 5 && Object.values(f.probes).every((probe) => probe.refused);
const f1 = f.blocks.filter((b) => b.fault !== null);
const f2 = f.blocks.filter((b) => b.transitRejected !== null);
const c4 = f1.length === 1 && f1[0]!.workload === "warm-then-cold" && f1[0]!.fault!.lostTasks > 0 && f1[0]!.fault!.redoIdentical
  && f.ledger.fixed.every((arm) => arm.families.filter((item) => item.lostTasks > 0).map((item) => item.workload).join(",") === "warm-then-cold" && arm.families.find((item) => item.workload === "warm-then-cold")!.lostTasks === f1[0]!.fault!.lostTasks)
  && f2.length === 1 && f2[0]!.transitRejected!.rejections >= 1 && f2[0]!.peerRecall !== null && f2[0]!.peerRecall.rejections === 0 && f2[0]!.peerRecall.hits === f2[0]!.peerRecall.served && f2[0]!.learningAdmitted;
const complete = f.workloads.every((w) => f.blocks.filter((b) => b.workload === w.id).reduce((s, b) => s + b.tasks, 0) === w.tasks && f.ledger.fixed.every((arm) => arm.families.some((item) => item.workload === w.id && item.tasks === w.tasks)));
const recomputed = { C1: c1, C2: c2, C3: c3, C4: c4, C5: c5 };
const verdict = !f.evidence.ok || !complete || !f.repeatability.identical ? "INSUFFICIENT_EVIDENCE" : Object.values(recomputed).every(Boolean) ? "MET" : "NOT MET";
check("C1-C5 and the verdict recompute independently from the recorded numbers and equal the fixture's",
  JSON.stringify(recomputed) === JSON.stringify(f.evaluation.criteria) && verdict === f.verdict && f.evaluation.complete === complete
  && f.evaluation.primary.adaptiveTotal === a.total.numerator && f.evaluation.primary.bestFixed.total === best.ledger.total.numerator && f.evaluation.primary.difference === best.ledger.total.numerator - a.total.numerator,
  `${JSON.stringify(recomputed)} ${verdict}`);
console.log(`     primary: adaptive ${a.total.numerator} vs best fixed ${best.action} ${best.ledger.total.numerator} (${f.ledger.fixed.map((arm) => `${arm.action} ${arm.ledger.total.numerator}`).join(", ")}) → ${f.verdict}`);
check("every adaptive block stays within its op budget and its predicted cost equals its measured execution", f.blocks.every((b) => b.withinBudget && b.predicted === b.execution));
check("the full experiment ran twice with identical results, and the V1.4 and AR-1 evidence hashes matched", f.repeatability.identical && f.evidence.ok && f.evidence.v14.matches && f.evidence.ar1.matches);
check("strategic constraints recorded: power needs real board, acquisition gate LOCKED (0 of 5), V1.5 PROPOSED, feedback not a gate, acquisition later, 4D-SCP STUB not called, no PHI, no clinical claims, no Level 4 writes",
  f.power === "needs real board" && f.acquisition_gate === "LOCKED (0 of 5)" && f.hardware_correspondence.includes("PROPOSED") && f.customer_feedback_gate === false && f.customer_acquisition.startsWith("later")
  && f.scp_stub.label.startsWith("4D-SCP STUB") && !f.scp_stub.called && !f.scp_stub.integrated && f.phi === false && f.clinical_claims === false && f.level4_writes === false);

// ---------------------------------------------------------------------------
// 5. Page

const page = read(PAGE);
const section = read(SECTION);
check("the page data regenerates identically from the fixture and the preregistration", read(AR2_VIEW_PATH) === ar2ViewFile(fixtureText, preregText));
const pageRemoved = diffLines(AR2_BASE, PAGE, "-");
const pageAdded = diffLines(AR2_BASE, PAGE, "+");
check("the agent-runtime page only gained the AR-2 import, the header link, and the AR-2 section (additive; AR-1 content unchanged)",
  pageRemoved.length === 0 && pageAdded.length === 6 && pageAdded.filter((line) => line.trim() !== "+").every((line) => /AgentRuntimeAR2Section|data-ar2-header-link|href="#ar2"|AR-1 below is unchanged history|<\/p>/.test(line)) && page.includes("<AgentRuntimeAR2Section />"),
  `${pageRemoved.length} removed, ${pageAdded.length} added`);
check("the AR-2 section shows the verdict badge, per-workload comparison, policy, ledger, faults, probes, amendments, caveats, smoke disclosure, and strategic constraints",
  ["data-ar2-verdict-badge", "data-ar2-comparison", "data-ar2-policy", "data-ar2-ledger", "data-ar2-faults", "data-ar2-probes", "data-ar2-amendments", "data-ar2-caveat", "data-ar2-smoke", "data-ar2-strategic", 'id="ar2"'].every((tag) => section.includes(tag)));
check("links back into the pipeline and the 4D-SCP STUB label are on the section", ['href="/workspace"', 'href="/workbench"', 'href="/workbench/proof"', 'href="/workbench/acceptance"', 'href="/workbench/virtual-silicon"', "SCP_STUB_LABEL"].every((s) => section.includes(s)));
const wordingFiles = [...AR2_PATHS.filter((rel) => existsSync(join(root, rel)) && !rel.startsWith("scripts/")), PAGE];
const badWording = wordingFiles.filter((rel) => /\bLayers?\b/.test(read(rel)) || /\bpatients?\b|\bdiagnos(is|es|e|tic)\b/i.test(read(rel)));
check("no tier wording, patient, or diagnosis wording in AR-2 files or the page", badWording.length === 0, badWording.join(", "));

// ---------------------------------------------------------------------------
// 6. Immutability, scope, routes

const ar1Untouched = AR1_PATHS.filter((rel) => rel !== PAGE && rel !== "scripts/check-agent-runtime.ts").filter((rel) => git("diff", AR2_BASE, AR2_END, "--", rel) !== "");
check("AR-1 files (engine, fixtures, section, data, demo, paths) are byte-identical to main", ar1Untouched.length === 0, ar1Untouched.join(", "));
const EARLIER = [...readdirSync(join(root, "scripts")).filter((name) => /^check-virtual-silicon(-v[0-9.]+a?)?\.ts$/.test(name)).map((name) => `scripts/${name}`), "scripts/check-agent-runtime.ts"];
const editedEarlier = EARLIER.filter((rel) => git("diff", AR2_BASE, AR2_END, "--", rel) !== "");
const badEarlier = editedEarlier.filter((rel) => diffLines(AR2_BASE, rel, "-").length !== 0 || diffLines(AR2_BASE, rel, "+").length !== 2 || !diffLines(AR2_BASE, rel, "+").every((line) => line.includes("agent-runtime AR-2") && line.includes("AR2_PATHS")));
check(`earlier checks only gained the AR-2 import and one AR2_PATHS line each (${editedEarlier.length} files, 0 lines removed)`, badEarlier.length === 0, badEarlier.join(", "));
const pkgAdded = diffLines(AR2_BASE, "package.json", "+");
check("package.json only gained the two AR-2 scripts", diffLines(AR2_BASE, "package.json", "-").length === 0 && pkgAdded.length === 2 && pkgAdded.every((line) => /"(check:)?agent-runtime(-|:)ar2"/.test(line)), pkgAdded.join(" | "));
const changed = new Set<string>();
for (const line of git("diff", "--name-only", AR2_BASE, AR2_END).split("\n")) if (line.trim()) changed.add(line.trim());
const allow = new Set([...AR2_PATHS, PAGE, "package.json", ...EARLIER]);
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the AR-2 files, the agent-runtime page, package scripts, and the earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const protectedHits = [...changed].filter((rel) => /^src\/lib\/level4\//.test(rel) || /^hw\/scp4d\/rtl\//.test(rel) || /roe|misdiagnos|global-snapshot|\/global\//i.test(rel)
  || (/^fixtures\//.test(rel) && !/^fixtures\/capability\/ar-2(-prereg)?\.json$/.test(rel)) || /VirtualSilicon|virtual-silicon\/|LicensingNotice|ProofToPilot|AgentRuntimeSection|agent-runtime-ar1/.test(rel) || rel === "README.md");
check("protected paths untouched: Level 4, ROE, Global Misdiagnosis, 4D-SCP RTL, every earlier fixture, V0-V1.4 sections and engines, AR-1, licensing, README", protectedHits.length === 0, protectedHits.join(", "));
const walk = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((name) => { const rel = `${dir}/${name}`; return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel]; });
const routes = (list: string[]) => list.filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel)).sort().join(",");
const appChanged = [...changed].filter((rel) => rel.startsWith("src/app/"));
check("routes: none added, deleted, or renamed; the only src/app change is the agent-runtime page (pipeline pages byte-identical)",
  routes(git("ls-tree", "-r", "--name-only", AR2_BASE, "src/app").split("\n")) === routes(walk("src/app")) && appChanged.join(",") === PAGE && !git("diff", "--name-status", "-M", AR2_BASE, AR2_END, "--", "src/app").split("\n").some((line) => /^(R|D|A)/.test(line)));

console.log(`${failures === 0 ? "PASS" : "FAIL"} check-agent-runtime-ar2 (${count} checks)`);
if (failures > 0) process.exit(1);
