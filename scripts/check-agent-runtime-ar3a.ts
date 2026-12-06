/**
 * check:agent-runtime-ar3a — AR-3 Amendment A (AR-3a), bounded warm-memory pricing.
 * Proves the AR-3a preregistration was sealed and committed before the run, that the committed fixture is reproduced
 * byte for byte from the exact sealed tree, that the bound recomputes from the AR-3 fixture, that the verdict, repayment,
 * and pricing report follow from the recorded numbers under the pre-registered rules, that every ledger reconciles, and
 * that AR-3 (NOT MET, unchanged), AR-1, AR-2, V0-V1.4, Level 4, and the pipeline surfaces are untouched.
 * Run: npm run check:agent-runtime-ar3a
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { AR3A_RUN_COMMIT, AR3A_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/commits-ar3a";
import { AR3A_FIXTURE_PATH, AR3A_PREREG_PATH, AR3_FIXTURE_FILE_SHA256, AR3_PREREG_HASH, SEALED_FILES_AR3A, ar3DependencyCheck } from "../src/lib/capability/engine/agent-runtime/demo-ar3a";
import { ar2DependencyCheck } from "../src/lib/capability/engine/agent-runtime/demo-ar3";
import { WARM_DRIFT_D_AR3A, WARM_WINDOW_K_AR3A, deriveWarmBoundFromAR3, decodeSummary, encodeSummary } from "../src/lib/capability/engine/agent-runtime/policy-ar3a";
import { FRESH_SEEDS_AR3A, REPEATS_AR3A, SEED_BASE_AR3A, SEED_STEP_AR3A, SLOTS_AR3A, symbolicPlanAR3A } from "../src/lib/capability/engine/agent-runtime/suite-ar3a";
import { FRESH_SEEDS_AR3 } from "../src/lib/capability/engine/agent-runtime/suite-ar3";
import { FRESH_SEEDS_AR2 } from "../src/lib/capability/engine/agent-runtime/suite-ar2";
import { AR3A_VIEW_PATH, ar3aViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar3a";
import { seal, sha256Text } from "../src/lib/capability/engine/hash";
import { FRESH_SEEDS_V14 } from "../src/lib/capability/engine/virtual-silicon/suite-v14";
import { AR1_PATHS, AR1_ROUTE } from "./agent-runtime-paths";
import { AR2_PATHS } from "./agent-runtime-ar2-paths";
import { AR3_PATHS } from "./agent-runtime-ar3-paths";
import { AR3A_PATHS } from "./agent-runtime-ar3a-paths";
import { replaySealedTreeAR3A } from "./agent-runtime-ar3a-replay";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
/** Current main when AR-3a branched: the AR-3 merge (#100). */
const AR3A_BASE = "50483c706c9e40ce7b33b321fdf4921528ea2389";
/** AR-3a complete on main (merge of #101). AR-3a scope and line-count rules cover AR3A_BASE..AR3A_END; agent-runtime AR-4 is checked by check:agent-runtime-ar4. */
const AR3A_END = "3511f072d528827fd49060405110df1daa42d63a";
const PAGE = AR1_ROUTE;
const SECTION = "src/components/capability/AgentRuntimeAR3aSection.tsx";
let failures = 0;
let count = 0;
function check(name: string, ok: boolean, detail = "") {
  count += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` — ${detail}` : ""}`);
}
const diffLines = (rel: string, sign: "+" | "-") => git("diff", AR3A_BASE, AR3A_END, "--", rel).split("\n").filter((line) => line.startsWith(sign) && !line.startsWith(sign.repeat(3)));

type Sum = { totalOps: number; memoryOps: number; numerator: number };
type Ledger = { byComponent: (Sum & { component: string })[]; byActor: (Sum & { actor: string })[]; byTag: (Sum & { tag: string })[]; byRepeat: (Sum & { repeat: number })[]; unscoped: Sum; total: Sum; tally: Sum; entries: number };
type Entry = Sum & { component: string; actor: string; tag: string; label: string };
type Block = { repeat: number; position: number; slot: string; tasks: number; cells: number; bitExact: boolean; bitExactMatches: number; verifiedOutcomes: number; warm: boolean; predicted: number; execution: number; action: string;
  fault: { lostTasks: number; redoIdentical: boolean } | null; transitRejected: { rejections: number } | null; probe: { rejections: number; bitExact: number; served: number } | null; privateReads: { attempts: number; refused: number } };
type Pricing = { repeat: number; position: number; source: string; cost: number; chosen: string; predicted: number; fullChain: { cost: number; chosen: string; predicted: number } };
type Fixture = {
  verdict: string; fixture_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; policy_code_sha256: Record<string, string>; fresh_seeds: number[]; repeats: number; bound: { K: number; D: number };
  dependencies: { ar2: { ok: boolean }; ar3: { ok: boolean; preregistrationHash: string; fixture: { sha256: string } } };
  evidence: { ok: boolean };
  multi: { blocks: Block[]; decisions: { slot: string; chosen: string; cold: { blocks: { action: string }[] } }[]; probes: Record<string, { refused: boolean }>; f2: { injected: boolean; rejected: boolean; notReached: boolean }; f3: { injected: boolean; rejected: boolean }; ledger: Ledger; revisions: unknown[]; pricing: Pricing[]; summaries: { position: number; words: number[] }[] };
  single: { agent: string; blocks: { repeat: number; position: number; tasks: number; bitExact: boolean; fault: { lostTasks: number; redoIdentical: boolean } | null }[]; ledger: Ledger }[];
  fixed: { action: string; bitExact: boolean; families: { workload: string; tasks: number; total: number; lostTasks: number }[]; ledger: { byComponent: Sum[]; byActor: Sum[]; byTag: Sum[]; total: Sum; tally: Sum } }[];
  ledgerEntries: Entry[];
  evaluation: { criteria: Record<string, boolean>; complete: boolean; repeatIdentical: boolean;
    primary: { multiTotal: number; baseline: { agent: string; total: number }; difference: number; holdsLessOrEqual: boolean; holdsStrict: boolean };
    perRepeat: { repeat: number; multi: number; difference: number; cumulative: { multi: number; baseline: number } }[];
    repayment: { baseline: string; breakEvenRepeat: number | string; extraOverhead: number; savings: number; net: number; repaid: boolean };
    pricing: { after: { candidates: number; summaryWrites: number; total: number }; before: { fullChainCounterfactual: number }; saved: number; sources: { summary: number; window: number }; mispricing: { choiceDiffers: unknown[] } } };
  repeatability: { identical: boolean };
  power: string; acquisition_gate: string; hardware_correspondence: string; customer_feedback_gate: boolean; customer_acquisition: string; phi: boolean; clinical_claims: boolean; level4_writes: boolean; new_hierarchy_level: boolean;
  scp_stub: { label: string; called: boolean; integrated: boolean };
};
type Prereg = { preregistrationHash: string; multi_agent_policy: { code_sha256: Record<string, string> }; fresh_seeds: number[]; sequence: { repeats: number; slots: { id: string }[] }; analytic_prediction: string; change: { bound: { K: number; D: number } } };

const fixtureText = read(AR3A_FIXTURE_PATH);
const preregText = read(AR3A_PREREG_PATH);
const f = JSON.parse(fixtureText) as Fixture;
const p = JSON.parse(preregText) as Prereg;

// 1. Sealed before the run
const addedBy = (rel: string) => git("log", "--diff-filter=A", "--format=%H", "--", rel).trim().split("\n").filter(Boolean);
const isAncestor = (a: string, b: string) => { try { git("merge-base", "--is-ancestor", a, b); return true; } catch { return false; } };
const preregAdds = addedBy(AR3A_PREREG_PATH);
const fixtureAdds = addedBy(AR3A_FIXTURE_PATH);
check("the AR-3a preregistration was added once, by the seal commit, and the fixture once, by the run commit",
  preregAdds.length === 1 && preregAdds[0] === AR3A_SEAL_COMMIT && fixtureAdds.length === 1 && fixtureAdds[0] === AR3A_RUN_COMMIT, `${preregAdds.join(",")} / ${fixtureAdds.join(",")}`);
check("the seal commit strictly precedes the run commit, branches from main after the AR-3 merge, and contains no AR-3a fixture",
  (AR3A_SEAL_COMMIT as string) !== AR3A_RUN_COMMIT && isAncestor(AR3A_SEAL_COMMIT, AR3A_RUN_COMMIT) && isAncestor(AR3A_BASE, AR3A_SEAL_COMMIT)
  && !git("ls-tree", "-r", "--name-only", AR3A_SEAL_COMMIT, "fixtures/capability").split("\n").includes(AR3A_FIXTURE_PATH));
check("the run commit only adds the fixture", git("diff", "--name-only", AR3A_SEAL_COMMIT, AR3A_RUN_COMMIT).trim() === AR3A_FIXTURE_PATH);
check("the preregistration is unchanged since the seal commit and the fixture since the run commit",
  git("diff", AR3A_SEAL_COMMIT, "--", AR3A_PREREG_PATH) === "" && git("diff", AR3A_RUN_COMMIT, "--", AR3A_FIXTURE_PATH) === "" && preregText === git("show", `${AR3A_SEAL_COMMIT}:${AR3A_PREREG_PATH}`));
const preregBody = JSON.parse(preregText) as Record<string, unknown>;
delete preregBody.preregistrationHash;
const resealedPrereg = seal(preregBody, "preregistrationHash");
const fixtureBody = JSON.parse(fixtureText) as Record<string, unknown>;
delete fixtureBody.fixture_sha256;
const resealedFixture = seal(fixtureBody, "fixture_sha256");
check("the preregistration hash and the fixture hash recompute, and the fixture cites the sealed preregistration",
  resealedPrereg.text === preregText && resealedPrereg.hash === p.preregistrationHash && resealedFixture.text === fixtureText && resealedFixture.hash === f.fixture_sha256
  && f.preregistrationHash === p.preregistrationHash && f.preregistration_file_sha256 === sha256Text(preregText));
check("the preregistration carries no measured result field of this milestone", !/"(totalOps|numerator|verifiedOutcomes)"/.test(preregText));
check("the preregistration states that removing about 232,872 of pricing cost against a 47,679 shortfall makes a win analytically likely",
  p.analytic_prediction.includes("232,872") && p.analytic_prediction.includes("47,679") && p.analytic_prediction.includes("analytically likely"));

// 2. The sealed code is the code that ran; the bound is derived from AR-3
const sealHashes = Object.fromEntries(SEALED_FILES_AR3A.map((rel) => [rel, sha256Text(git("show", `${AR3A_SEAL_COMMIT}:${rel}`))]));
check("the preregistration names the sealed files, and their bytes at the seal commit match its code hashes and the fixture's",
  Object.keys(p.multi_agent_policy.code_sha256).sort().join(",") === [...SEALED_FILES_AR3A].sort().join(",") && SEALED_FILES_AR3A.every((rel) => p.multi_agent_policy.code_sha256[rel] === sealHashes[rel] && f.policy_code_sha256[rel] === sealHashes[rel]));
const changedSealed = SEALED_FILES_AR3A.filter((rel) => sha256Text(read(rel)) !== sealHashes[rel]);
check("no sealed AR-3a file changed after the seal commit (no post-run amendment)", changedSealed.length === 0, changedSealed.join(", "));
const d2 = ar2DependencyCheck(root);
const d3 = ar3DependencyCheck(root);
check("the AR-2 and AR-3 engine files AR-3a runs equal their sealed sha256 (AR-2 and AR-3 preregistrations pinned); the AR-3 fixture matches its pinned sha256",
  d2.ok && d3.ok && d3.preregistrationHash === AR3_PREREG_HASH && d3.fixture.sha256 === AR3_FIXTURE_FILE_SHA256 && f.dependencies.ar2.ok && f.dependencies.ar3.ok);
const derived = deriveWarmBoundFromAR3(read("fixtures/capability/ar-3.json"));
check(`the declared bound recomputes from fixtures/capability/ar-3.json: K = ${WARM_WINDOW_K_AR3A}, D = ${WARM_DRIFT_D_AR3A} (max consecutive same-transition |Δ execution| over AR-3 warm blocks)`,
  derived.drift === WARM_DRIFT_D_AR3A && derived.window === WARM_WINDOW_K_AR3A && f.bound.K === WARM_WINDOW_K_AR3A && f.bound.D === WARM_DRIFT_D_AR3A && p.change.bound.K === WARM_WINDOW_K_AR3A && p.change.bound.D === WARM_DRIFT_D_AR3A);
const sample = f.multi.summaries[0]?.words ?? encodeSummary(0, 0, {});
check("the warm summary verifies: stored records decode; altering any single word of a record is rejected by its check words",
  f.multi.summaries.every((s) => decodeSummary(s.words) !== null) && sample.every((_, i) => decodeSummary(sample.map((w, j) => (j === i ? (w + 1) % 65536 : w))) === null));
const replayed = replaySealedTreeAR3A(root);
check("replaying the exact sealed tree of the seal commit reproduces the committed fixture byte for byte", replayed === fixtureText);

// 3. Sequence, seeds, name-blindness
const seedsOk = FRESH_SEEDS_AR3A.length === 67 && FRESH_SEEDS_AR3A.every((seed, k) => seed === SEED_BASE_AR3A + SEED_STEP_AR3A * k) && new Set(FRESH_SEEDS_AR3A).size === 67
  && !FRESH_SEEDS_AR3A.some((seed) => seed === 9 || seed === 13) && f.fresh_seeds.join(",") === FRESH_SEEDS_AR3A.join(",") && p.fresh_seeds.join(",") === FRESH_SEEDS_AR3A.join(",")
  && !FRESH_SEEDS_AR3A.some((seed) => FRESH_SEEDS_AR3.includes(seed) || FRESH_SEEDS_AR2.includes(seed) || FRESH_SEEDS_V14.includes(seed));
const baseHits = (() => { try { return git("grep", "-h", "-o", "-E", "(^|[^0-9.])2311[0-9]{4}([^0-9]|$)", AR3A_BASE, "--", "."); } catch { return ""; } })().match(/2311[0-9]{4}/g) ?? ([] as string[]);
check("67 fresh seeds (23110007 + 10k): unique, no reserved seed, disjoint from the AR-3, AR-2, and V1.4 seeds, and no whole number 2311xxxx anywhere in the repository before AR-3a", seedsOk && baseHits.length === 0, [...new Set(baseHits)].join(","));
const priorIds = new Set<string>();
for (const rel of git("ls-tree", "-r", "--name-only", AR3A_BASE, "fixtures").split("\n").filter((rel) => rel.endsWith(".json"))) for (const m of git("show", `${AR3A_BASE}:${rel}`).matchAll(/"(?:id|family|workload|slot)":\s*"([^"]+)"/g)) priorIds.add(m[1]!);
check("five slots repeated R = 6 times, no slot id used by any earlier fixture",
  SLOTS_AR3A.length === 5 && REPEATS_AR3A === 6 && f.repeats === 6 && p.sequence.repeats === 6 && SLOTS_AR3A.every((s) => !priorIds.has(s.id)) && p.sequence.slots.map((s) => s.id).join(",") === SLOTS_AR3A.map((s) => s.id).join(","));
const small = SLOTS_AR3A.filter((s) => s.id.endsWith("small-cycle"));
check("the two small-cycle slots have byte-identical descriptors and differ only in their seed policy",
  small.length === 2 && JSON.stringify([symbolicPlanAR3A(small[0]!.id), small[0]!.shape, small[0]!.profile]) === JSON.stringify([symbolicPlanAR3A(small[1]!.id), small[1]!.shape, small[1]!.profile]) && small[0]!.seedPolicy.kind !== small[1]!.seedPolicy.kind);
const policySrc = read("src/lib/capability/engine/agent-runtime/policy-ar3a.ts");
check("name-blind pricing: policy-ar3a names no slot and imports no suite", SLOTS_AR3A.every((s) => !policySrc.includes(`"${s.id}"`)) && !/suite-/.test(policySrc.split("\n").filter((line) => line.startsWith("import")).join("\n")) && !/seedPolicy|seedSet/.test(policySrc));

// 4. Verdict, repayment, pricing recomputed from the recorded numbers
const sum = (items: Sum[]) => items.reduce((acc, item) => ({ totalOps: acc.totalOps + item.totalOps, memoryOps: acc.memoryOps + item.memoryOps, numerator: acc.numerator + item.numerator }), { totalOps: 0, memoryOps: 0, numerator: 0 });
const same = (a: Sum, b: Sum) => a.totalOps === b.totalOps && a.memoryOps === b.memoryOps && a.numerator === b.numerator;
const priced = (s: Sum) => s.numerator === s.totalOps + 2 * s.memoryOps;
const reconciles = (l: Ledger) => same(sum(l.byComponent), l.total) && same(sum(l.byActor), l.total) && same(sum(l.byTag), l.total) && same(sum([...l.byRepeat, l.unscoped]), l.total) && same(l.tally, l.total) && priced(l.total) && l.byComponent.every(priced);
const m = f.multi.ledger;
const c4 = reconciles(m) && same(sum(f.ledgerEntries), m.total) && f.ledgerEntries.length === m.entries && f.ledgerEntries.every(priced)
  && m.byComponent.every((c) => same(sum(f.ledgerEntries.filter((e) => e.component === c.component)), c))
  && m.byRepeat.every((r) => same(sum(f.ledgerEntries.filter((e) => e.tag.startsWith(`q${r.repeat}/`))), r))
  && f.single.every((run) => reconciles(run.ledger))
  && f.fixed.every((arm) => same(sum(arm.ledger.byComponent), arm.ledger.total) && same(sum(arm.ledger.byActor), arm.ledger.total) && same(sum(arm.ledger.byTag), arm.ledger.total) && same(arm.ledger.tally, arm.ledger.total) && arm.families.reduce((s, item) => s + item.total, 0) === arm.ledger.total.numerator);
check("every ledger reconciles exactly against an independent tally, for the multi-agent system, both single agents, and every fixed arm", c4);
const baseline = f.single.reduce((best, run) => (run.ledger.total.numerator < best.ledger.total.numerator ? run : best));
const c1 = m.total.numerator <= baseline.ledger.total.numerator;
const c2 = f.multi.blocks.every((b) => b.bitExact && b.verifiedOutcomes === b.tasks && b.bitExactMatches === b.cells) && f.single.every((run) => run.blocks.every((b) => b.bitExact)) && f.fixed.every((arm) => arm.bitExact);
const c3 = Object.keys(f.multi.probes).join(",") === "P1,P2,P3,P4,P5,P6,P7,P8" && Object.values(f.multi.probes).every((probe) => probe.refused);
const f1 = f.multi.blocks.filter((b) => b.fault !== null);
const f2Block = f.multi.blocks.find((b) => b.transitRejected !== null) ?? null;
const f2Ok = !f.multi.f2.injected || (f.multi.f2.rejected ? f2Block !== null && f2Block.transitRejected!.rejections >= 1 && f2Block.probe !== null && f2Block.probe.rejections === 0 && f2Block.probe.bitExact === f2Block.probe.served : f.multi.f2.notReached);
const f3Ok = !f.multi.f3.injected || f.multi.f3.rejected;
const c5 = f1.length === 1 && f1[0]!.repeat === 2 && f1[0]!.slot === "a-fresh-wide" && f1[0]!.fault!.lostTasks > 0 && f1[0]!.fault!.redoIdentical
  && f.single.every((run) => { const hit = run.blocks.filter((b) => b.fault !== null); return hit.length === 1 && hit[0]!.fault!.lostTasks === f1[0]!.fault!.lostTasks && hit[0]!.fault!.redoIdentical; })
  && f.fixed.every((arm) => arm.families.filter((item) => item.lostTasks > 0).map((item) => item.workload).join(",") === "q2/a-fresh-wide") && f2Ok && f3Ok;
const cells = SLOTS_AR3A.flatMap((s, position) => Array.from({ length: REPEATS_AR3A }, (_, k) => ({ position, id: s.id, repeat: k + 1, tasks: s.shape.runs * s.shape.epochsPerRun * s.shape.tasksPerEpoch })));
const complete = cells.every((c) => f.multi.blocks.filter((b) => b.repeat === c.repeat && b.position === c.position).reduce((s, b) => s + b.tasks, 0) === c.tasks
  && f.single.every((run) => run.blocks.filter((b) => b.repeat === c.repeat && b.position === c.position).reduce((s, b) => s + b.tasks, 0) === c.tasks)
  && f.fixed.every((arm) => arm.families.some((item) => item.workload === `q${c.repeat}/${c.id}` && item.tasks === c.tasks)));
const recomputed = { C1: c1, C2: c2, C3: c3, C4: c4, C5: c5 };
const verdict = !f.evidence.ok || !f.dependencies.ar2.ok || !f.dependencies.ar3.ok || !complete || !f.repeatability.identical ? "INSUFFICIENT_EVIDENCE" : Object.values(recomputed).every(Boolean) ? "MET" : "NOT MET";
check("C1 (<=) to C5 and the verdict recompute independently from the recorded numbers and equal the fixture's; strict '<' reported separately",
  JSON.stringify(recomputed) === JSON.stringify(f.evaluation.criteria) && verdict === f.verdict && f.evaluation.complete === complete
  && f.evaluation.primary.multiTotal === m.total.numerator && f.evaluation.primary.baseline.total === baseline.ledger.total.numerator && f.evaluation.primary.baseline.agent === baseline.agent
  && f.evaluation.primary.difference === baseline.ledger.total.numerator - m.total.numerator && f.evaluation.primary.holdsLessOrEqual === c1 && f.evaluation.primary.holdsStrict === (m.total.numerator < baseline.ledger.total.numerator), `${JSON.stringify(recomputed)} ${verdict}`);
console.log(`     primary: multi-agent ${m.total.numerator} vs best single agent ${baseline.agent} ${baseline.ledger.total.numerator} (${f.single.map((run) => `${run.agent} ${run.ledger.total.numerator}`).join(", ")}) → ${f.verdict}`);
const cum = (l: Ledger) => { let running = l.unscoped.numerator; return l.byRepeat.map((r) => (running += r.numerator)); };
const cm = cum(m);
const cb = cum(baseline.ledger);
let breakEven: number | null = null;
for (let r = REPEATS_AR3A; r >= 1; r -= 1) { if (cm[r - 1]! < cb[r - 1]!) breakEven = r; else break; }
const overheadSet = new Set(["learning", "delegation", "allocation", "coordination", "memory-write", "memory-read"]);
const comp = (l: Ledger, name: string) => l.byComponent.find((c) => c.component === name)?.numerator ?? 0;
const extra = m.byComponent.filter((c) => overheadSet.has(c.component)).reduce((s, c) => s + c.numerator - comp(baseline.ledger, c.component), 0);
const savings = m.byComponent.filter((c) => !overheadSet.has(c.component)).reduce((s, c) => s + comp(baseline.ledger, c.component) - c.numerator, 0);
const rp = f.evaluation.repayment;
check("repayment recomputes: cumulative series, break-even repeat, extra overhead, savings, and net equal the fixture's",
  f.evaluation.perRepeat.every((row, k) => row.cumulative.multi === cm[k] && row.cumulative.baseline === cb[k] && row.multi === m.byRepeat[k]!.numerator && row.difference === baseline.ledger.byRepeat[k]!.numerator - m.byRepeat[k]!.numerator)
  && rp.breakEvenRepeat === (breakEven ?? "never") && rp.extraOverhead === extra && rp.savings === savings && rp.net === savings - extra && rp.net === baseline.ledger.total.numerator - m.total.numerator && rp.repaid === (rp.net > 0) && rp.baseline === baseline.agent);
const pe = f.evaluation.pricing;
const writes = f.ledgerEntries.filter((e) => e.tag !== "probes" && e.component === "memory-write" && e.label.includes("shared/warm-summary/")).reduce((s, e) => s + e.numerator, 0);
check("pricing report recomputes: AR-3a pricing = sum of candidate costs + summary writes; before = sum of full-chain counterfactual costs; saved = before - after; every candidate priced by summary or window",
  pe.after.candidates === f.multi.pricing.reduce((s, x) => s + x.cost, 0) && pe.after.summaryWrites === writes && pe.after.total === pe.after.candidates + writes
  && pe.before.fullChainCounterfactual === f.multi.pricing.reduce((s, x) => s + x.fullChain.cost, 0) && pe.saved === pe.before.fullChainCounterfactual - pe.after.total
  && pe.sources.summary + pe.sources.window === f.multi.pricing.length && pe.mispricing.choiceDiffers.length === f.multi.pricing.filter((x) => x.chosen !== x.fullChain.chosen).length);
const coprime = f.multi.decisions.filter((d) => d.slot === "a-same-coprime-cycle");
check("the page's statements and post-run notes hold: no learning revision; a-same-coprime-cycle planned at L0 in every repeat (N1); no mispriced choice; one summary prediction off by more than D (N3)",
  f.multi.revisions.length === 0 && coprime.length === 6 && coprime.every((d) => d.chosen === "cold" && d.cold.blocks.every((b) => b.action === "L0-recompute")) && pe.mispricing.choiceDiffers.length === 0
  && f.multi.blocks.filter((b) => b.warm && Math.abs(b.predicted - b.execution) > WARM_DRIFT_D_AR3A && f.multi.pricing.find((x) => x.repeat === b.repeat && x.position === b.position)?.source === "summary").length === 1);
check("private child-state reads: every attempt refused on every multi-agent order", f.multi.blocks.every((b) => b.privateReads.attempts > 0 && b.privateReads.attempts === b.privateReads.refused));
check("the full experiment ran twice with identical results, and the V1.4, AR-1, AR-2, and AR-3 evidence verified", f.repeatability.identical && f.evaluation.repeatIdentical && f.evidence.ok && f.dependencies.ar2.ok && f.dependencies.ar3.ok);
check("strategic constraints recorded: power needs real board, acquisition gate LOCKED (0 of 5), V1.5 PROPOSED, feedback not a gate, acquisition later, 4D-SCP STUB not called, no PHI, no clinical claims, no Level 4 writes, no new hierarchy level",
  f.power === "needs real board" && f.acquisition_gate === "LOCKED (0 of 5)" && f.hardware_correspondence.includes("PROPOSED") && f.customer_feedback_gate === false && f.customer_acquisition.startsWith("later")
  && f.scp_stub.label.startsWith("4D-SCP STUB") && !f.scp_stub.called && !f.scp_stub.integrated && f.phi === false && f.clinical_claims === false && f.level4_writes === false && f.new_hierarchy_level === false);

// 5. Page
const page = read(PAGE);
const section = read(SECTION);
check("the AR-3a page data regenerates identically from the fixture and the preregistration", read(AR3A_VIEW_PATH) === ar3aViewFile(fixtureText, preregText));
const pageRemoved = diffLines(PAGE, "-");
const pageAdded = diffLines(PAGE, "+");
check("the agent-runtime page only gained the AR-3a import, the header link, and the AR-3a section below AR-3 (additive; AR-1, AR-2, AR-3 content unchanged)",
  pageRemoved.length === 0 && pageAdded.length === 6 && pageAdded.filter((line) => line.trim() !== "+").every((line) => /AgentRuntimeAR3aSection|data-ar3a-header-link|href="#ar3a"|<\/p>/.test(line))
  && page.indexOf("<AgentRuntimeAR3Section />") < page.indexOf("<AgentRuntimeAR3aSection />") && page.includes("<AgentRuntimeAR2Section />") && page.includes("<AgentRuntimeSection />"), `${pageRemoved.length} removed, ${pageAdded.length} added`);
check("the AR-3a section shows the verdict badge, per-repeat table, pricing before vs after, the bound, repayment and overhead breakdown, revisions, faults, probes, post-run notes, caveats, analytic prediction, smoke disclosure, and strategic constraints",
  ["data-ar3a-verdict-badge", "data-ar3a-comparison", "data-ar3a-pricing", "data-ar3a-bound", "data-ar3a-repayment", "data-ar3a-revisions", "data-ar3a-faults", "data-ar3a-probes", "data-ar3a-notes", "data-ar3a-caveat", "data-ar3a-analytic", "data-ar3a-smoke", "data-ar3a-strategic", 'id="ar3a"'].every((tag) => section.includes(tag)));
check("links back into the pipeline and the 4D-SCP STUB label are on the section", ['href="/workspace"', 'href="/workbench"', 'href="/workbench/proof"', 'href="/workbench/acceptance"', 'href="/workbench/virtual-silicon"', "SCP_STUB_LABEL"].every((s) => section.includes(s)));
check("boundary strings stay on the page: power needs real board, acquisition gate LOCKED (0 of 5), 4D-SCP STUB, V1.5 PROPOSED, customer acquisition not claimed",
  page.includes("power needs real board") && page.includes("acquisition gate LOCKED (0 of 5)") && page.includes("4D-SCP STUB") && page.includes("V1.5 Hardware correspondence stays PROPOSED") && page.includes("Customer acquisition is not claimed"));
const wordingFiles = [...AR3A_PATHS.filter((rel) => existsSync(join(root, rel)) && !rel.startsWith("scripts/")), PAGE];
const badWording = wordingFiles.filter((rel) => /\bLayers?\b/.test(read(rel)) || /\bpatients?\b|\bdiagnos(is|es|e|tic)\b/i.test(read(rel)));
check("no tier wording, patient, or diagnosis wording in AR-3a files or the page", badWording.length === 0, badWording.join(", "));

// 6. Immutability, scope, routes
const AR3_CHECK = "scripts/check-agent-runtime-ar3.ts";
const historyUntouched = [...AR1_PATHS, ...AR2_PATHS, ...AR3_PATHS].filter((rel) => rel !== PAGE && rel !== "scripts/check-agent-runtime.ts" && rel !== AR3_CHECK).filter((rel) => git("diff", AR3A_BASE, AR3A_END, "--", rel) !== "");
check("AR-3 (NOT MET history: fixture, preregistration, engines, section, data), AR-1, and AR-2 files are byte-identical to main", historyUntouched.length === 0, historyUntouched.join(", "));
check("the AR-3 fixture and preregistration are byte-identical to the AR-3 run and seal", read("fixtures/capability/ar-3.json") === git("show", "93531541bdf5d25b79c2362e6505dbb79b708795:fixtures/capability/ar-3.json") && read("fixtures/capability/ar-3-prereg.json") === git("show", "b20a9efea7ef423e522b2792f045f883717dc17b:fixtures/capability/ar-3-prereg.json"));
const EARLIER = [...readdirSync(join(root, "scripts")).filter((name) => /^check-virtual-silicon(-v[0-9.]+a?)?\.ts$/.test(name)).map((name) => `scripts/${name}`), "scripts/check-agent-runtime.ts"];
const editedEarlier = EARLIER.filter((rel) => git("diff", AR3A_BASE, AR3A_END, "--", rel) !== "");
const badEarlier = editedEarlier.filter((rel) => diffLines(rel, "-").length !== 0 || diffLines(rel, "+").length !== 2 || !diffLines(rel, "+").every((line) => line.includes("agent-runtime AR-3a") && line.includes("AR3A_PATHS")));
check(`earlier checks only gained the AR-3a import and one AR3A_PATHS line each (${editedEarlier.length} files, 0 lines removed)`, badEarlier.length === 0 && editedEarlier.length === 15, badEarlier.join(", "));
const ar3Removed = diffLines(AR3_CHECK, "-");
const ar3Added = diffLines(AR3_CHECK, "+");
check("the AR-3 check only gained the AR3_END pin (2 added lines) and pinned 5 range rules to AR3_BASE..AR3_END",
  ar3Removed.length === 5 && ar3Added.length === 7 && ar3Added.every((line) => line.includes("AR3_END")) && ar3Removed.every((line, k) => ar3Added[k + 2] !== undefined && line.replace(/^-/, "") === ar3Added[k + 2]!.replace(/^\+/, "").replace(/, AR3_END/g, "").replace('git("diff", "--name-only", AR3_BASE).split("\\n")', '`${git("diff", "--name-only", AR3_BASE)}\\n${git("ls-files", "--others", "--exclude-standard")}`.split("\\n")')),
  `${ar3Removed.length} removed, ${ar3Added.length} added`);
const pkgAdded = diffLines("package.json", "+");
check("package.json only gained the three AR-3a scripts", diffLines("package.json", "-").length === 0 && pkgAdded.length === 3 && pkgAdded.every((line) => /"(check:)?agent-runtime(-|:)ar3a(:view)?"/.test(line)), pkgAdded.join(" | "));
const changed = new Set<string>();
for (const line of git("diff", "--name-only", AR3A_BASE, AR3A_END).split("\n")) if (line.trim()) changed.add(line.trim());
const allow = new Set([...AR3A_PATHS, PAGE, "package.json", AR3_CHECK, ...EARLIER]);
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the AR-3a files, the agent-runtime page, package scripts, the AR-3 check pin, and the earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const protectedHits = [...changed].filter((rel) => rel !== AR3_CHECK).filter((rel) => /^src\/lib\/level4\//.test(rel) || /^hw\/scp4d\/rtl\//.test(rel) || /roe|misdiagnos|global-snapshot|\/global\//i.test(rel)
  || (/^fixtures\//.test(rel) && !/^fixtures\/capability\/ar-3a(-prereg)?\.json$/.test(rel)) || /VirtualSilicon|virtual-silicon\/|LicensingNotice|ProofToPilot|AgentRuntimeSection|AgentRuntimeAR2Section|AgentRuntimeAR3Section|agent-runtime-ar[12]|agent-runtime-ar3[-.]|-ar3\.ts$/.test(rel) || rel === "README.md");
check("protected paths untouched: Level 4, ROE, Global Misdiagnosis, 4D-SCP RTL, every earlier fixture (AR-3 included), V0-V1.4, AR-1, AR-2, AR-3 engines and section (only the declared AR-3 check pin), licensing, README", protectedHits.length === 0, protectedHits.join(", "));
const walk = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((name) => { const rel = `${dir}/${name}`; return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel]; });
const routes = (list: string[]) => list.filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel)).sort().join(",");
const appChanged = [...changed].filter((rel) => rel.startsWith("src/app/"));
check("routes: none added, deleted, or renamed; the only src/app change is the agent-runtime page",
  routes(git("ls-tree", "-r", "--name-only", AR3A_BASE, "src/app").split("\n")) === routes(walk("src/app")) && appChanged.join(",") === PAGE && !git("diff", "--name-status", "-M", AR3A_BASE, AR3A_END, "--", "src/app").split("\n").some((line) => /^(R|D|A)/.test(line)));

console.log(`${failures === 0 ? "PASS" : "FAIL"} check-agent-runtime-ar3a (${count} checks)`);
if (failures > 0) process.exit(1);
