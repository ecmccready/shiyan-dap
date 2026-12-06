/**
 * check:agent-runtime-ar4 — AR-4, Autonomous Agent Deployment and Verified Learning.
 * Proves the AR-4 preregistration was sealed and committed before the run, that the committed fixture is reproduced byte
 * for byte from the exact sealed tree, that the template prior re-derives from the sealed AR-3/AR-3a sequences, that the
 * verdict and every learning-changed decision follow from the recorded numbers under the pre-registered rules, that every
 * ledger reconciles against an independent tally, and that AR-3a (MET), AR-3, AR-2, AR-1, V0-V1.4, Level 4, and the
 * pipeline surfaces are untouched.
 * Run: npm run check:agent-runtime-ar4
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { AR4_RUN_COMMIT, AR4_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/commits-ar4";
import { AR3A_RUN_COMMIT, AR3A_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/commits-ar3a";
import { AR3A_FIXTURE_FILE_SHA256, AR3A_PREREG_HASH, AR4_FIXTURE_PATH, AR4_PREREG_PATH, FAULT_F1_AR4, SEALED_FILES_AR4, ar3aDependencyCheck, isObservationProduction, templateCheckAR4 } from "../src/lib/capability/engine/agent-runtime/demo-ar4";
import { ar2DependencyCheck } from "../src/lib/capability/engine/agent-runtime/demo-ar3";
import { ar3DependencyCheck } from "../src/lib/capability/engine/agent-runtime/demo-ar3a";
import { decodeObservationAR4, encodeObservationAR4 } from "../src/lib/capability/engine/agent-runtime/policy-ar4";
import { FRESH_SEEDS_AR4, REPEATS_AR4, SEED_BASE_AR4, SEED_STEP_AR4, SLOTS_AR4 } from "../src/lib/capability/engine/agent-runtime/suite-ar4";
import { FRESH_SEEDS_AR3A } from "../src/lib/capability/engine/agent-runtime/suite-ar3a";
import { FRESH_SEEDS_AR3 } from "../src/lib/capability/engine/agent-runtime/suite-ar3";
import { FRESH_SEEDS_AR2 } from "../src/lib/capability/engine/agent-runtime/suite-ar2";
import { AR4_VIEW_PATH, ar4ViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar4";
import { seal, sha256Text } from "../src/lib/capability/engine/hash";
import { FRESH_SEEDS_V14 } from "../src/lib/capability/engine/virtual-silicon/suite-v14";
import { AR1_PATHS, AR1_ROUTE } from "./agent-runtime-paths";
import { AR2_PATHS } from "./agent-runtime-ar2-paths";
import { AR3_PATHS } from "./agent-runtime-ar3-paths";
import { AR3A_PATHS } from "./agent-runtime-ar3a-paths";
import { AR4_PATHS } from "./agent-runtime-ar4-paths";
import { replaySealedTreeAR4 } from "./agent-runtime-ar4-replay";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
/** Current main when AR-4 branched: the AR-3a merge (#101). */
const AR4_BASE = "3511f072d528827fd49060405110df1daa42d63a";
/** Pinned at AR-5: the AR-4 merge (#102); AR-4's own diff is AR4_BASE..AR4_END so later milestones do not disturb it. */
const AR4_END = "94a22d09b2e9902d184feeca5dba4580763a399c";
const PAGE = AR1_ROUTE;
const SECTION = "src/components/capability/AgentRuntimeAR4Section.tsx";
let failures = 0;
let count = 0;
function check(name: string, ok: boolean, detail = "") {
  count += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` — ${detail}` : ""}`);
}
const diffLines = (rel: string, sign: "+" | "-") => git("diff", AR4_BASE, AR4_END, "--", rel).split("\n").filter((line) => line.startsWith(sign) && !line.startsWith(sign.repeat(3)));

type Sum = { totalOps: number; memoryOps: number; numerator: number };
type Ledger = { byComponent: (Sum & { component: string })[]; byActor: (Sum & { actor: string })[]; byTag: (Sum & { tag: string })[]; byRepeat: (Sum & { repeat: number })[]; unscoped: Sum; total: Sum; tally: Sum; entries: number };
type Entry = Sum & { component: string; actor: string; tag: string; label: string };
type Belief = { source: string; observedAt?: number } | null;
type Decision = { repeat: number; position: number; slot: string; streamed: boolean; belief: Belief; choice: string };
type Block = { repeat: number; position: number; slot: string; tasks: number; cells: number; bitExact: boolean; bitExactMatches: number; verifiedOutcomes: number; fault: { lostTasks: number; redoIdentical: boolean } | null; cut: { lostNumerator: number } | null; privateReads: { attempts: number; refused: number } };
type Multi = { learning: boolean; decisions: Decision[]; blocks: Block[]; probes: Record<string, { refused: boolean }>; f2: { injected: boolean; rejected: boolean }; f3: { injected: boolean; rejected: boolean }; ledger: Ledger; observationEvents: { repeat: number; position: number; admitted: boolean }[] };
type Fixture = {
  verdict: string; fixture_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; policy_code_sha256: Record<string, string>; fresh_seeds: number[]; repeats: number;
  dependencies: { ar2: { ok: boolean }; ar3: { ok: boolean }; ar3a: { ok: boolean; preregistrationHash: string; fixture: { sha256: string } }; templates: { ok: boolean } };
  evidence: { ok: boolean };
  multi: Multi; control: Multi;
  single: { agent: string; blocks: { repeat: number; position: number; tasks: number; bitExact: boolean; fault: { lostTasks: number; redoIdentical: boolean } | null }[]; ledger: Ledger }[];
  fixed: { action: string; bitExact: boolean; families: { workload: string; tasks: number; total: number; lostTasks: number }[]; ledger: { byComponent: Sum[]; byActor: Sum[]; byTag: Sum[]; total: Sum; tally: Sum } }[];
  ledgerEntries: Entry[]; controlLedgerEntries: Entry[];
  evaluation: { criteria: Record<string, boolean>; complete: boolean; repeatIdentical: boolean; primary: { learningTotal: number; best: { id: string; total: number }; margin: number; baselines: { id: string; total: number }[] };
    learningChanges: { repeat: number; slot: string; learningBlockCost: { total: number }; controlBlockCost: number; qualifies: boolean; causedByBeliefUpdate: boolean }[]; nonLearningDifferences: unknown[]; qualifying: number };
  repeatability: { identical: boolean };
  power: string; acquisition_gate: string; hardware_correspondence: string; customer_feedback_gate: boolean; customer_acquisition: string; phi: boolean; clinical_claims: boolean; level4_writes: boolean; new_hierarchy_level: boolean;
  scp_stub: { label: string; called: boolean; integrated: boolean };
};
type Prereg = { preregistrationHash: string; runtime: { code_sha256: Record<string, string> }; fresh_seeds: number[]; sequence: { repeats: number; slots: { id: string }[] }; honest_statement: string; pre_seal_smoke_tests: string };

const fixtureText = read(AR4_FIXTURE_PATH);
const preregText = read(AR4_PREREG_PATH);
const f = JSON.parse(fixtureText) as Fixture;
const p = JSON.parse(preregText) as Prereg;

// 1. Sealed before the run
const addedBy = (rel: string) => git("log", "--diff-filter=A", "--format=%H", "--", rel).trim().split("\n").filter(Boolean);
const isAncestor = (a: string, b: string) => { try { git("merge-base", "--is-ancestor", a, b); return true; } catch { return false; } };
const preregAdds = addedBy(AR4_PREREG_PATH);
const fixtureAdds = addedBy(AR4_FIXTURE_PATH);
check("the AR-4 preregistration was added once, by the seal commit, and the fixture once, by the run commit",
  preregAdds.length === 1 && preregAdds[0] === AR4_SEAL_COMMIT && fixtureAdds.length === 1 && fixtureAdds[0] === AR4_RUN_COMMIT, `${preregAdds.join(",")} / ${fixtureAdds.join(",")}`);
check("the seal commit strictly precedes the run commit, branches from main after the AR-3a merge, and contains no AR-4 fixture",
  (AR4_SEAL_COMMIT as string) !== AR4_RUN_COMMIT && isAncestor(AR4_SEAL_COMMIT, AR4_RUN_COMMIT) && isAncestor(AR4_BASE, AR4_SEAL_COMMIT)
  && !git("ls-tree", "-r", "--name-only", AR4_SEAL_COMMIT, "fixtures/capability").split("\n").includes(AR4_FIXTURE_PATH));
check("the run commit only adds the fixture", git("diff", "--name-only", AR4_SEAL_COMMIT, AR4_RUN_COMMIT).trim() === AR4_FIXTURE_PATH);
check("the preregistration is unchanged since the seal commit and the fixture since the run commit",
  git("diff", AR4_SEAL_COMMIT, "--", AR4_PREREG_PATH) === "" && git("diff", AR4_RUN_COMMIT, "--", AR4_FIXTURE_PATH) === "" && preregText === git("show", `${AR4_SEAL_COMMIT}:${AR4_PREREG_PATH}`));
const preregBody = JSON.parse(preregText) as Record<string, unknown>;
delete preregBody.preregistrationHash;
const resealedPrereg = seal(preregBody, "preregistrationHash");
const fixtureBody = JSON.parse(fixtureText) as Record<string, unknown>;
delete fixtureBody.fixture_sha256;
const resealedFixture = seal(fixtureBody, "fixture_sha256");
check("the preregistration hash and the fixture hash recompute, and the fixture cites the sealed preregistration",
  resealedPrereg.text === preregText && resealedPrereg.hash === p.preregistrationHash && resealedFixture.text === fixtureText && resealedFixture.hash === f.fixture_sha256
  && f.preregistrationHash === p.preregistrationHash && f.preregistration_file_sha256 === sha256Text(preregText));
check("the preregistration carries no measured result field of this milestone, the honest statement, and a written smoke disclosure",
  !/"(totalOps|numerator|verifiedOutcomes)"/.test(preregText) && p.honest_statement.includes("CONSTRUCTED") && p.honest_statement.includes("does not test whether such workloads occur in the wild") && p.pre_seal_smoke_tests !== "TBD" && p.pre_seal_smoke_tests.includes("not part of the AR-4 test"));

// 2. The sealed code is the code that ran
const sealHashes = Object.fromEntries(SEALED_FILES_AR4.map((rel) => [rel, sha256Text(git("show", `${AR4_SEAL_COMMIT}:${rel}`))]));
check("the preregistration names the sealed files, and their bytes at the seal commit match its code hashes and the fixture's",
  Object.keys(p.runtime.code_sha256).sort().join(",") === [...SEALED_FILES_AR4].sort().join(",") && SEALED_FILES_AR4.every((rel) => p.runtime.code_sha256[rel] === sealHashes[rel] && f.policy_code_sha256[rel] === sealHashes[rel]));
const changedSealed = SEALED_FILES_AR4.filter((rel) => sha256Text(read(rel)) !== sealHashes[rel]);
check("no sealed AR-4 file changed after the seal commit (no post-run amendment)", changedSealed.length === 0, changedSealed.join(", "));
const d2 = ar2DependencyCheck(root);
const d3 = ar3DependencyCheck(root);
const d3a = ar3aDependencyCheck(root);
check("the AR-2, AR-3, and AR-3a engine files equal their sealed sha256 (preregistrations pinned); the AR-3a fixture matches its pinned sha256",
  d2.ok && d3.ok && d3a.ok && d3a.preregistrationHash === AR3A_PREREG_HASH && d3a.fixture.sha256 === AR3A_FIXTURE_FILE_SHA256 && f.dependencies.ar2.ok && f.dependencies.ar3.ok && f.dependencies.ar3a.ok);
const tc = templateCheckAR4(root);
check("the template prior re-derives from the sealed AR-3 and AR-3a preregistrations (5 distinct input-rule sets) and equals the declared one", tc.ok && tc.derived.length === 5 && f.dependencies.templates.ok);
const sample = encodeObservationAR4(2, 1, [["o0", "o1", "o2", "o3"], ["o1", "o0", "o3", "o2"]]);
check("observation records verify: a record decodes; altering any single word is rejected by its check words",
  decodeObservationAR4(sample) !== null && sample.every((_, i) => decodeObservationAR4(sample.map((w, j) => (j === i ? w + 1 : w))) === null));
const replayed = replaySealedTreeAR4(root);
check("replaying the exact sealed tree of the seal commit reproduces the committed fixture byte for byte", replayed === fixtureText);

// 3. Sequence, seeds, name-blindness
const n = FRESH_SEEDS_AR4.length;
const seedsOk = n === 221 && FRESH_SEEDS_AR4.every((seed, k) => seed === SEED_BASE_AR4 + SEED_STEP_AR4 * k) && new Set(FRESH_SEEDS_AR4).size === n && !FRESH_SEEDS_AR4.some((seed) => seed === 9 || seed === 13)
  && f.fresh_seeds.join(",") === FRESH_SEEDS_AR4.join(",") && p.fresh_seeds.join(",") === FRESH_SEEDS_AR4.join(",")
  && FRESH_SEEDS_AR4.every((seed) => String(seed).startsWith("2419")) && !FRESH_SEEDS_AR4.some((seed) => FRESH_SEEDS_AR3A.includes(seed) || FRESH_SEEDS_AR3.includes(seed) || FRESH_SEEDS_AR2.includes(seed) || FRESH_SEEDS_V14.includes(seed));
const baseHits = (() => { try { return git("grep", "-h", "-o", "-E", "(^|[^0-9.])2419[0-9]{4}([^0-9]|$)", AR4_BASE, "--", "."); } catch { return ""; } })().match(/2419[0-9]{4}/g) ?? ([] as string[]);
check("221 fresh seeds (24190003 + 10k): unique, no reserved seed, disjoint from the AR-3a, AR-3, AR-2, and V1.4 seeds, none with the 1406/1506/1853/2207/2311 prefixes, and no whole number 2419xxxx anywhere in the repository before AR-4", seedsOk && baseHits.length === 0, [...new Set(baseHits)].join(","));
const priorIds = new Set<string>();
for (const rel of git("ls-tree", "-r", "--name-only", AR4_BASE, "fixtures").split("\n").filter((rel) => rel.endsWith(".json"))) for (const m of git("show", `${AR4_BASE}:${rel}`).matchAll(/"(?:id|family|workload|slot)":\s*"([^"]+)"/g)) priorIds.add(m[1]!);
const streamed = SLOTS_AR4.filter((s) => s.streamed);
check("six slots repeated R = 6 times, no slot id used by any earlier fixture; three streamed slots with byte-identical headers",
  SLOTS_AR4.length === 6 && REPEATS_AR4 === 6 && f.repeats === 6 && p.sequence.repeats === 6 && SLOTS_AR4.every((s) => !priorIds.has(s.id)) && p.sequence.slots.map((s) => s.id).join(",") === SLOTS_AR4.map((s) => s.id).join(",")
  && streamed.length === 3 && new Set(streamed.map((s) => JSON.stringify([s.shape, s.profile]))).size === 1);
const policySrc = read("src/lib/capability/engine/agent-runtime/policy-ar4.ts");
const runtimeSrc = read("src/lib/capability/engine/agent-runtime/runtime-ar4.ts");
const multiSrc = runtimeSrc.slice(runtimeSrc.indexOf("export function runMultiAgentAR4"), runtimeSrc.indexOf("export function runSingleAgentAR4"));
check("plan-blind streamed slots: policy-ar4 names no slot and reads no seed policy; the multi-agent runtime reads a slot's true plan only when the slot is not streamed",
  SLOTS_AR4.every((s) => !policySrc.includes(`"${s.id}"`) && !runtimeSrc.includes(`"${s.id}"`)) && !/seedPolicy|seedSet/.test(policySrc + runtimeSrc)
  && (multiSrc.match(/slot\.plans/g) ?? []).length === 1 && multiSrc.includes("slot.streamed ? null : slot.plans[repeat - 1]!"));

// 4. Verdict and learning-changed decisions recomputed from the recorded numbers
const sum = (items: Sum[]) => items.reduce((acc, item) => ({ totalOps: acc.totalOps + item.totalOps, memoryOps: acc.memoryOps + item.memoryOps, numerator: acc.numerator + item.numerator }), { totalOps: 0, memoryOps: 0, numerator: 0 });
const same = (a: Sum, b: Sum) => a.totalOps === b.totalOps && a.memoryOps === b.memoryOps && a.numerator === b.numerator;
const priced = (s: Sum) => s.numerator === s.totalOps + 2 * s.memoryOps;
const reconciles = (l: Ledger) => same(sum(l.byComponent), l.total) && same(sum(l.byActor), l.total) && same(sum(l.byTag), l.total) && same(sum([...l.byRepeat, l.unscoped]), l.total) && same(l.tally, l.total) && priced(l.total) && l.byComponent.every(priced);
const multiReconciles = (m: Multi, entries: Entry[]) => reconciles(m.ledger) && same(sum(entries), m.ledger.total) && entries.length === m.ledger.entries && entries.every(priced)
  && m.ledger.byComponent.every((c) => same(sum(entries.filter((e) => e.component === c.component)), c)) && m.ledger.byRepeat.every((r) => same(sum(entries.filter((e) => e.tag.startsWith(`q${r.repeat}/`))), r));
const c4 = multiReconciles(f.multi, f.ledgerEntries) && multiReconciles(f.control, f.controlLedgerEntries) && f.single.every((run) => reconciles(run.ledger))
  && f.fixed.every((arm) => same(sum(arm.ledger.byComponent), arm.ledger.total) && same(sum(arm.ledger.byActor), arm.ledger.total) && same(sum(arm.ledger.byTag), arm.ledger.total) && same(arm.ledger.tally, arm.ledger.total) && arm.families.reduce((s, item) => s + item.total, 0) === arm.ledger.total.numerator);
check("every ledger reconciles exactly against an independent tally (learning arm and control from their entries; both single agents; every fixed arm)", c4);
const baselineTotals = [{ id: "control", total: f.control.ledger.total.numerator }, ...f.single.map((run) => ({ id: run.agent === "agent-1" ? "B1" : "B2", total: run.ledger.total.numerator })), ...f.fixed.map((arm) => ({ id: `fixed-${arm.action}`, total: arm.ledger.total.numerator }))];
const best = baselineTotals.reduce((a, b) => (b.total < a.total ? b : a));
const c1 = f.multi.ledger.total.numerator < best.total;
const exactMulti = (m: Multi) => m.blocks.every((b) => b.bitExact && b.verifiedOutcomes === b.tasks && b.bitExactMatches === b.cells);
const c2 = exactMulti(f.multi) && exactMulti(f.control) && f.single.every((run) => run.blocks.every((b) => b.bitExact)) && f.fixed.every((arm) => arm.bitExact);
const c3 = [f.multi, f.control].every((m) => Object.keys(m.probes).join(",") === "P1,P2,P3,P4,P5,P6,P7,P8,P9" && Object.values(m.probes).every((probe) => probe.refused));
const f1Of = (m: Multi) => { const hit = m.blocks.filter((b) => b.fault !== null); return hit.length === 1 && hit[0]!.repeat === FAULT_F1_AR4.repeat && hit[0]!.slot === "b-fresh-wide" && hit[0]!.fault!.lostTasks > 0 && hit[0]!.fault!.redoIdentical; };
const c5 = f1Of(f.multi) && f1Of(f.control)
  && f.single.every((run) => { const hit = run.blocks.filter((b) => b.fault !== null); return hit.length === 1 && hit[0]!.fault!.lostTasks > 0 && hit[0]!.fault!.redoIdentical; })
  && f.fixed.every((arm) => arm.families.filter((item) => item.lostTasks > 0).map((item) => item.workload).join(",") === "q2/b-fresh-wide")
  && f.multi.f2.injected && f.multi.f2.rejected && !f.control.f2.injected && [f.multi, f.control].every((m) => !m.f3.injected || m.f3.rejected);
const tagCost = (entries: Entry[], tag: string, production: boolean) => entries.filter((e) => e.tag === tag && isObservationProduction(e.label) === production).reduce((s, e) => s + e.numerator, 0);
const changes = f.multi.decisions.flatMap((d) => {
  const c = f.control.decisions.find((item) => item.repeat === d.repeat && item.position === d.position)!;
  if (c.choice === d.choice) return [];
  const observedAt = d.belief?.source === "observed" ? d.belief.observedAt! : null;
  const learningCost = tagCost(f.ledgerEntries, `q${d.repeat}/${d.slot}`, false) + (observedAt === null ? 0 : tagCost(f.ledgerEntries, `q${observedAt}/${d.slot}`, true));
  const controlCost = tagCost(f.controlLedgerEntries, `q${d.repeat}/${d.slot}`, false) + tagCost(f.controlLedgerEntries, `q${d.repeat}/${d.slot}`, true);
  return [{ repeat: d.repeat, slot: d.slot, caused: observedAt !== null, learningCost, controlCost, qualifies: observedAt !== null && learningCost < controlCost }];
});
const qualifying = changes.filter((c) => c.caused && c.qualifies).length;
const c6 = qualifying >= 1;
const cells = SLOTS_AR4.flatMap((s, position) => Array.from({ length: REPEATS_AR4 }, (_, k) => ({ position, id: s.id, repeat: k + 1, tasks: s.shape.runs * s.shape.epochsPerRun * s.shape.tasksPerEpoch })));
const covers = (blocks: { repeat: number; position: number; tasks: number }[], c: { repeat: number; position: number; tasks: number }) => blocks.filter((b) => b.repeat === c.repeat && b.position === c.position).reduce((s, b) => s + b.tasks, 0) === c.tasks;
const complete = cells.every((c) => covers(f.multi.blocks, c) && covers(f.control.blocks, c) && f.single.every((run) => covers(run.blocks, c)) && f.fixed.every((arm) => arm.families.some((item) => item.workload === `q${c.repeat}/${c.id}` && item.tasks === c.tasks)));
const recomputed = { C1: c1, C2: c2, C3: c3, C4: c4, C5: c5, C6: c6 };
const deps = f.evidence.ok && f.dependencies.ar2.ok && f.dependencies.ar3.ok && f.dependencies.ar3a.ok && f.dependencies.templates.ok;
const verdict = !deps || !complete || !f.repeatability.identical ? "INSUFFICIENT_EVIDENCE" : Object.values(recomputed).every(Boolean) ? "MET" : "NOT MET";
check("C1 (strict <, against the minimum of control, B1, B2, fixed L0/L1/L2) to C6 and the verdict recompute independently from the recorded numbers and equal the fixture's",
  JSON.stringify(recomputed) === JSON.stringify(f.evaluation.criteria) && verdict === f.verdict && f.evaluation.complete === complete && f.evaluation.primary.learningTotal === f.multi.ledger.total.numerator
  && f.evaluation.primary.best.id === best.id && f.evaluation.primary.best.total === best.total && f.evaluation.primary.margin === best.total - f.multi.ledger.total.numerator
  && JSON.stringify(f.evaluation.primary.baselines.map((b) => [b.id, b.total])) === JSON.stringify(baselineTotals.map((b) => [b.id, b.total])), `${JSON.stringify(recomputed)} ${verdict}`);
console.log(`     primary: learning arm ${f.multi.ledger.total.numerator} vs best baseline ${best.id} ${best.total} (${baselineTotals.map((b) => `${b.id} ${b.total}`).join(", ")}) → ${f.verdict}`);
const recorded = f.evaluation.learningChanges;
check("every learning-changed decision recomputes from the decisions and the ledger entries (cause, block costs with the learning share, qualification), and none is a non-learning difference",
  recorded.length === changes.filter((c) => c.caused).length && f.evaluation.nonLearningDifferences.length === changes.filter((c) => !c.caused).length && f.evaluation.qualifying === qualifying
  && recorded.every((r, k) => { const c = changes.filter((item) => item.caused)[k]!; return r.repeat === c.repeat && r.slot === c.slot && r.learningBlockCost.total === c.learningCost && r.controlBlockCost === c.controlCost && r.qualifies === c.qualifies; }),
  `${recorded.length} recorded, ${changes.length} recomputed`);
console.log(`     learning-changed decisions: ${changes.filter((c) => c.caused).length} (${qualifying} qualifying): ${changes.map((c) => `${c.slot}@${c.repeat} ${c.controlCost - c.learningCost}`).join(", ")}`);
check("learning only updates from admitted observations, only in the learning arm; the control never forms a belief other than the prior",
  f.multi.observationEvents.every((o) => o.admitted) && f.control.observationEvents.length === 0 && f.control.decisions.every((d) => d.belief === null || d.belief.source === "prior")
  && f.multi.decisions.filter((d) => d.belief?.source === "observed").every((d) => f.multi.observationEvents.some((o) => o.repeat === d.belief!.observedAt && o.position === d.position && o.admitted)));
check("the page's post-run notes hold: the best baseline is the control (N1); one bound refusal, on b-stream-regime at repeat 4, in the learning arm only (N3)",
  best.id === "control" && f.multi.blocks.filter((b) => b.cut !== null).length === 1 && f.multi.blocks.find((b) => b.cut !== null)!.slot === "b-stream-regime" && f.multi.blocks.find((b) => b.cut !== null)!.repeat === 4 && f.control.blocks.every((b) => b.cut === null));
check("private child-state reads: every attempt refused on every order of both arms", [f.multi, f.control].every((m) => m.blocks.every((b) => b.privateReads.attempts > 0 && b.privateReads.attempts === b.privateReads.refused)));
check("the full experiment ran twice with identical results, and the V1.4, AR-1, AR-2, AR-3, and AR-3a evidence verified", f.repeatability.identical && f.evaluation.repeatIdentical && deps);
check("strategic constraints recorded: power needs real board, acquisition gate LOCKED (0 of 5), V1.5 PROPOSED (separate track), feedback not a gate, acquisition later, 4D-SCP STUB not called, no PHI, no clinical claims, no Level 4 writes, no new hierarchy level",
  f.power === "needs real board" && f.acquisition_gate === "LOCKED (0 of 5)" && f.hardware_correspondence.includes("PROPOSED") && f.hardware_correspondence.includes("separate track") && f.customer_feedback_gate === false && f.customer_acquisition.startsWith("later")
  && f.scp_stub.label.startsWith("4D-SCP STUB") && !f.scp_stub.called && !f.scp_stub.integrated && f.phi === false && f.clinical_claims === false && f.level4_writes === false && f.new_hierarchy_level === false);

// 5. Page
const page = read(PAGE);
const section = read(SECTION);
check("the AR-4 page data regenerates identically from the fixture and the preregistration", read(AR4_VIEW_PATH) === ar4ViewFile(fixtureText, preregText));
const pageRemoved = diffLines(PAGE, "-");
const pageAdded = diffLines(PAGE, "+");
check("the agent-runtime page only gained the AR-4 import, the header link, and the AR-4 section below AR-3a (additive; AR-1, AR-2, AR-3, AR-3a content unchanged)",
  pageRemoved.length === 0 && pageAdded.length === 6 && pageAdded.filter((line) => line.trim() !== "+").every((line) => /AgentRuntimeAR4Section|data-ar4-header-link|href="#ar4"|<\/p>/.test(line))
  && page.indexOf("<AgentRuntimeAR3aSection />") < page.indexOf("<AgentRuntimeAR4Section />") && page.includes("<AgentRuntimeAR3Section />") && page.includes("<AgentRuntimeAR2Section />") && page.includes("<AgentRuntimeSection />"), `${pageRemoved.length} removed, ${pageAdded.length} added`);
check("the AR-4 section shows the verdict badge, the comparison with every baseline, the learning-change table, the overhead breakdown and supervision events, rules, faults, probes, post-run notes, caveats, the honest statement, the hardware-track note, analytic prediction, smoke disclosure, and strategic constraints",
  ["data-ar4-verdict-badge", "data-ar4-comparison", "data-ar4-changes", "data-ar4-overhead", "data-ar4-supervision", "data-ar4-rules", "data-ar4-faults", "data-ar4-probes", "data-ar4-notes", "data-ar4-caveat", "data-ar4-honest", "data-ar4-hardware-note", "data-ar4-analytic", "data-ar4-smoke", "data-ar4-strategic", 'id="ar4"'].every((tag) => section.includes(tag)));
check("links back into the pipeline and the 4D-SCP STUB label are on the section", ['href="/workspace"', 'href="/workbench"', 'href="/workbench/proof"', 'href="/workbench/acceptance"', 'href="/workbench/virtual-silicon"', "SCP_STUB_LABEL"].every((s) => section.includes(s)));
check("boundary strings stay on the page: power needs real board, acquisition gate LOCKED (0 of 5), 4D-SCP STUB, V1.5 PROPOSED, customer acquisition not claimed",
  page.includes("power needs real board") && page.includes("acquisition gate LOCKED (0 of 5)") && page.includes("4D-SCP STUB") && page.includes("V1.5 Hardware correspondence stays PROPOSED") && page.includes("Customer acquisition is not claimed"));
const wordingFiles = [...AR4_PATHS.filter((rel) => existsSync(join(root, rel)) && !rel.startsWith("scripts/")), PAGE];
const badWording = wordingFiles.filter((rel) => /\bLayers?\b/.test(read(rel)) || /\bpatients?\b|\bdiagnos(is|es|e|tic)\b/i.test(read(rel)));
check("no tier wording, patient, or diagnosis wording in AR-4 files or the page", badWording.length === 0, badWording.join(", "));

// 6. Immutability, scope, routes
const AR3A_CHECK = "scripts/check-agent-runtime-ar3a.ts";
const historyUntouched = [...AR1_PATHS, ...AR2_PATHS, ...AR3_PATHS, ...AR3A_PATHS].filter((rel) => rel !== PAGE && rel !== "scripts/check-agent-runtime.ts" && rel !== AR3A_CHECK).filter((rel) => git("diff", AR4_BASE, AR4_END, "--", rel) !== "");
check("AR-3a (MET: fixture, preregistration, engines, section, data), AR-3, AR-2, and AR-1 files are byte-identical to main", historyUntouched.length === 0, historyUntouched.join(", "));
check("the AR-3a fixture and preregistration are byte-identical to the AR-3a run and seal", read("fixtures/capability/ar-3a.json") === git("show", `${AR3A_RUN_COMMIT}:fixtures/capability/ar-3a.json`) && read("fixtures/capability/ar-3a-prereg.json") === git("show", `${AR3A_SEAL_COMMIT}:fixtures/capability/ar-3a-prereg.json`));
const EARLIER = [...readdirSync(join(root, "scripts")).filter((name) => /^check-virtual-silicon(-v[0-9.]+a?)?\.ts$/.test(name)).map((name) => `scripts/${name}`), "scripts/check-agent-runtime.ts"];
const editedEarlier = EARLIER.filter((rel) => git("diff", AR4_BASE, AR4_END, "--", rel) !== "");
const badEarlier = editedEarlier.filter((rel) => diffLines(rel, "-").length !== 0 || diffLines(rel, "+").length !== 2 || !diffLines(rel, "+").every((line) => line.includes("agent-runtime AR-4") && line.includes("AR4_PATHS")));
check(`earlier checks only gained the AR-4 import and one AR4_PATHS line each (${editedEarlier.length} files, 0 lines removed)`, badEarlier.length === 0 && editedEarlier.length === 15, badEarlier.join(", "));
const ar3aRemoved = diffLines(AR3A_CHECK, "-");
const ar3aAdded = diffLines(AR3A_CHECK, "+");
check("the AR-3a check only gained the AR3A_END pin (2 added lines) and pinned 5 range rules to AR3A_BASE..AR3A_END",
  ar3aRemoved.length === 5 && ar3aAdded.length === 7 && ar3aAdded.every((line) => line.includes("AR3A_END")) && ar3aRemoved.every((line, k) => ar3aAdded[k + 2] !== undefined && line.replace(/^-/, "") === ar3aAdded[k + 2]!.replace(/^\+/, "").replace(/, AR3A_END/g, "").replace('git("diff", "--name-only", AR3A_BASE).split("\\n")', '`${git("diff", "--name-only", AR3A_BASE)}\\n${git("ls-files", "--others", "--exclude-standard")}`.split("\\n")')),
  `${ar3aRemoved.length} removed, ${ar3aAdded.length} added`);
const pkgAdded = diffLines("package.json", "+");
check("package.json only gained the three AR-4 scripts", diffLines("package.json", "-").length === 0 && pkgAdded.length === 3 && pkgAdded.every((line) => /"(check:)?agent-runtime(-|:)ar4(:view)?"/.test(line)), pkgAdded.join(" | "));
const changed = new Set<string>();
for (const line of git("diff", "--name-only", AR4_BASE, AR4_END).split("\n")) if (line.trim()) changed.add(line.trim());
const allow = new Set([...AR4_PATHS, PAGE, "package.json", AR3A_CHECK, ...EARLIER]);
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the AR-4 files, the agent-runtime page, package scripts, the AR-3a check pin, and the earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const protectedHits = [...changed].filter((rel) => rel !== AR3A_CHECK).filter((rel) => /^src\/lib\/level4\//.test(rel) || /^hw\/scp4d\/rtl\//.test(rel) || /roe|misdiagnos|global-snapshot|\/global\//i.test(rel)
  || (/^fixtures\//.test(rel) && !/^fixtures\/capability\/ar-4(-prereg)?\.json$/.test(rel)) || /VirtualSilicon|virtual-silicon\/|LicensingNotice|ProofToPilot|AgentRuntimeSection|AgentRuntimeAR2Section|AgentRuntimeAR3Section|AgentRuntimeAR3aSection|agent-runtime-ar[123]|-ar[123]a?\.ts$/.test(rel) || rel === "README.md");
check("protected paths untouched: Level 4, ROE, Global Misdiagnosis, 4D-SCP RTL, every earlier fixture (AR-3a included), V0-V1.4, AR-1, AR-2, AR-3, AR-3a engines and sections (only the declared AR-3a check pin), licensing, README", protectedHits.length === 0, protectedHits.join(", "));
const walk = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((name) => { const rel = `${dir}/${name}`; return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel]; });
const routes = (list: string[]) => list.filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel)).sort().join(",");
const appChanged = [...changed].filter((rel) => rel.startsWith("src/app/"));
check("routes: none added, deleted, or renamed; the only src/app change is the agent-runtime page",
  routes(git("ls-tree", "-r", "--name-only", AR4_BASE, "src/app").split("\n")) === routes(walk("src/app")) && appChanged.join(",") === PAGE && !git("diff", "--name-status", "-M", AR4_BASE, AR4_END, "--", "src/app").split("\n").some((line) => /^(R|D|A)/.test(line)));

console.log(`${failures === 0 ? "PASS" : "FAIL"} check-agent-runtime-ar4 (${count} checks)`);
if (failures > 0) process.exit(1);
