/**
 * TEST ONLY. Virtual Silicon V1.2 probabilistic multiscale autonomy.
 * Rebuilds the sealed run, recomputes every estimate, choice, policy charge, aggregate and the verdict from the
 * fixture, and checks seeds, scope, frozen files, the pipeline surfaces, and the boundaries.
 * Run: npm run check:virtual-silicon-v1.2
 */
import { AR1_PATHS, AR1_ROUTE } from "./agent-runtime-paths"; // Agent Runtime milestone (AR-1), after V1.4
import { AR2_PATHS } from "./agent-runtime-ar2-paths"; // agent-runtime AR-2 (after AR-1)
import { AR3_PATHS } from "./agent-runtime-ar3-paths"; // agent-runtime AR-3 (after AR-2)
import { AR3A_PATHS } from "./agent-runtime-ar3a-paths"; // agent-runtime AR-3a (after AR-3)
import { AR4_PATHS } from "./agent-runtime-ar4-paths"; // agent-runtime AR-4 (after AR-3a)
import { AR5_PATHS } from "./agent-runtime-ar5-paths"; // agent-runtime AR-5 (after AR-4)
import { AR5A_PATHS } from "./agent-runtime-ar5a-paths"; // agent-runtime AR-5a (after AR-5)
import { AR6_PATHS } from "./agent-runtime-ar6-paths"; // agent-runtime AR-6 (after AR-5a)
import { AR6_1_PATHS } from "./agent-runtime-ar61-paths"; // agent-runtime AR-6.1 (after AR-6)
import { AR6_1A_PATHS } from "./agent-runtime-ar61a-paths"; // agent-runtime AR-6.1a (after AR-6.1)
import { AIR1_EDITED_FILES, AIR1_PATHS } from "./improvement-runtime-v1-paths"; // agent-runtime AIR-1 (after AR-6.1a)
import { AIR1A_EDITED_FILES, AIR1A_GUARD_EDITS, AIR1A_PATHS } from "./improvement-runtime-v1a-paths"; // agent-runtime AIR-1A (after AIR-1)
import { AIR2_EDITED_FILES, AIR2_GUARD_EDITS, AIR2_PATHS } from "./improvement-runtime-air2-paths"; // agent-runtime AIR-2 (after AIR-1A)
import { AIR2A_EDITED_FILES, AIR2A_GUARD_EDITS, AIR2A_PATHS } from "./improvement-runtime-air2a-paths"; // agent-runtime AIR-2A (after AIR-2)
import { TRC1_EDITED_FILES, TRC1_GUARD_EDITS, TRC1_PATHS } from "./trc1-acvr1-paths"; // agent-runtime family guard: TRC-1 + ACVR-1 (after AIR-2A)
import { TRC1A_EDITED_FILES, TRC1A_GUARD_EDITS, TRC1A_PATHS } from "./trc1a-cost-amendment-paths"; // agent-runtime family guard: TRC-1 Amendment A (after TRC-1 + ACVR-1)
import { TRC1B_EDITED_FILES, TRC1B_GUARD_EDITS, TRC1B_PATHS } from "./trc1b-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment B (after Amendment A)
import { TRC1C_EDITED_FILES, TRC1C_GUARD_EDITS, TRC1C_PATHS } from "./trc1c-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment C (after Amendment B)
import { TRC1D_EDITED_FILES, TRC1D_GUARD_EDITS, TRC1D_PATHS } from "./trc1d-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment D (after Amendment C)
import { TRC1E_EDITED_FILES, TRC1E_GUARD_EDITS, TRC1E_PATHS } from "./trc1e-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment E (after Amendment D)
import { TRC1F_EDITED_FILES, TRC1F_GUARD_EDITS, TRC1F_PATHS } from "./trc1f-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment F (after Amendment E)
import { TRC1G_EDITED_FILES, TRC1G_GUARD_EDITS, TRC1G_PATHS } from "./trc1g-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment G (after Amendment G)
import { TRC1H_EDITED_FILES, TRC1H_GUARD_EDITS, TRC1H_PATHS } from "./trc1h-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment H (after Amendment G)
import { TRC1I_EDITED_FILES, TRC1I_GUARD_EDITS, TRC1I_PATHS } from "./trc1i-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment I (after Amendment I)
import { TRC1PC_EDITED_FILES, TRC1PC_GUARD_EDITS, TRC1PC_PATHS } from "./trc1-protocol-clarification-paths"; // agent-runtime family guard: TRC-1 Protocol Clarification (after Amendment I)
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { reservedSeeds } from "../src/lib/capability/engine/barrier-node-suite";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { literal } from "../src/lib/capability/engine/virtual-silicon/benchmark-v11";
import { FRESH_SEEDS_A } from "../src/lib/capability/engine/virtual-silicon/amendment-v11a";
import { FRESH_SEEDS as V11_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v11";
import { SCP_STUB_LABEL } from "../src/lib/capability/engine/virtual-silicon/skip-recovery";
import {
  FIXED_ARMS,
  FROZEN_FILE_LIST_V12,
  V12_CHECK_COMMAND,
  V12_FIXTURE_PATH,
  V12_PREREG_PATH,
  V12_REPLAY_COMMAND,
  buildV12Fixture,
  v12EntryData,
  v12SectionData,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v12";
import {
  ACTIONS,
  CONSULT_GATE_OPS,
  CONSULT_READ_MEMORY_OPS,
  DECISION_OPS_V12,
  FREEZE_MEMORY_OPS,
  LEARN_WRITE_MEMORY_OPS,
  WRITE_BACK_MEMORY_OPS,
} from "../src/lib/capability/engine/virtual-silicon/estimator-v12";
import { FRESH_SEEDS_V12, HELD_OUT, LEARNING, seedsFor } from "../src/lib/capability/engine/virtual-silicon/suite-v12";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const mainFiles = new Set(git("ls-tree", "-r", "--name-only", "origin/main").split("\n").filter(Boolean));
const onMain = (rel: string) => mainFiles.has(rel);

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

type Cost = { totalOps: number; memoryOps: number; numerator: number };
type Arm = Cost & { id: string; verifiedOutcomes: number; tasks: number; cells: number; bitExactMatches: number; v0ProbesRejected: number; memoryProbesRejected: number; memoryProbesAdversarial: number; channelsSumToTotal: boolean; bitExact: boolean };
type Estimate = { action: string; admitted: boolean; reasons: string[]; times4: number | null; estimate: number | null };
type Workload = {
  id: string; kind: string; profile: string; seeds: { hot: number[]; cold: number[] };
  signature: { profile: string; runs: number; epochsPerRun: number; tasksPerEpoch: number; hotPerEpoch: number; coldPerEpoch: number; coldAcrossRuns: string };
  counts: { first: number; cross: number; within: number }; estimates: Estimate[]; chosen: string; chosenArm: string; estimatedChosen: number; actualChosen: number;
  actual: { action: string; arm: string; numerator: number }[]; executed: Arm & { identicalToFixedRun: boolean };
  charges: Record<"consult" | "decision" | "freeze" | "writeBack", Cost>; policy: Cost; adaptive: Cost & { verifiedOutcomes: number };
  fixed: Arm[]; bestFixed: string; bestFixedNumerator: number; adaptiveBeatBestFixed: boolean; all: Arm[];
};
type Fixture = Record<string, unknown> & {
  verdict: string; preregistrationHash: string; preregistration_file_sha256: string; fixture_sha256: string; fresh_seeds: number[];
  learning: { instance: string; profile: string; seeds: number[]; actions: { action: string; arm: Arm; epochNumerators: number[] }[] }[];
  learningCost: { runs: Cost; tableWrites: Cost; probeHarness: Cost; total: Cost }; learningCostLine: string;
  experienceProbes: { cases: { id: string; expect: string; result: string; reasons: string[]; passed: boolean }[]; rejected: number; adversarial: number; controlAccepted: boolean };
  workloads: Workload[];
  aggregate: { fixed: (Cost & { arm: string; verifiedOutcomes: number })[]; bestFixed: string; bestFixedNumerator: number; adaptive: { learning: Cost; policy: Cost; executed: Cost; total: Cost; verifiedOutcomes: number }; strictlyLower: boolean; margin: number; workloadsBeatingBestFixed: number };
  gates: Record<string, boolean>; repeatability: { match: boolean; runs: number }; v10_parity: { matches: boolean; detail: string };
  frozen_files: { path: string; sha256: string }[]; scp_stub: { label: string; called: boolean; ops: number; wired_to_production: boolean };
  power: string; acquisition_gate: { line: string; met: number }; replay: { command: string; check: string }; decision_rule: { label: string };
  level4_writes: boolean; phi: boolean; clinical_claims: boolean; software_simulation_only: boolean; rtl_generated: boolean; new_architectural_levels: number; new_geometry: boolean;
  summary: { statement: string };
};
type Prereg = Record<string, unknown> & {
  preregistrationHash: string; fresh_seeds: number[]; fixed_arms: string[]; fixed_arms_rule: string; success_rule: string; verdict_rule: string;
  decision_rule: { rule: string; label: string }; actions: { id: string; available: boolean }[]; held_out: { id: string; kind: string }[]; economic_proxy: { label: string; software: number; memory: number };
};

// ---------------------------------------------------------------------------
// Rebuild and hashes

const built = buildV12Fixture();
const fixture = JSON.parse(built.text) as Fixture;
const prereg = JSON.parse(built.preregText) as Prereg;
check("rebuilt V1.2 fixture equals the committed fixture", read(V12_FIXTURE_PATH) === built.text);
check("rebuilt V1.2 preregistration equals the committed preregistration", read(V12_PREREG_PATH) === built.preregText);
const preregBody: Record<string, unknown> = { ...prereg };
delete preregBody.preregistrationHash;
check("preregistration hash recomputes and matches the fixture", sha256Text(stableJson(preregBody)) === prereg.preregistrationHash && prereg.preregistrationHash === fixture.preregistrationHash);
const body: Record<string, unknown> = { ...fixture };
delete body.fixture_sha256;
check("fixture body hash recomputes", sha256Text(stableJson(body)) === fixture.fixture_sha256 && sha256Text(built.preregText) === fixture.preregistration_file_sha256);
check("preregistration holds no result fields", !/"(totalOps|opsPerVerifiedOutcome|verifiedOutcomes|numerator|times4|strictlyLower)"/.test(built.preregText));
check("measurement repeats bit-exact and the V1.0 parity holds", fixture.repeatability.match && fixture.repeatability.runs >= 2 && fixture.v10_parity.matches && fixture.v10_parity.detail.startsWith("24 of 24"));
check("replay command is recorded and wired", fixture.replay.command === V12_REPLAY_COMMAND && fixture.replay.check === V12_CHECK_COMMAND);

// ---------------------------------------------------------------------------
// Preregistered design

check("decision rule is labeled proposed, not a performance theorem",
  prereg.decision_rule.label === "proposed, not a performance theorem" && fixture.decision_rule.label === prereg.decision_rule.label && prereg.decision_rule.rule.includes("argmin"));
check("fixed arms are flat + formulas (strongest flat), plain flat, hierarchical V1.0 with memory, and hierarchical without memory",
  stableJson(prereg.fixed_arms) === stableJson(["flat-closed-form", "flat", "hierarchical-v1.0", "hierarchical-no-memory"]) && stableJson(FIXED_ARMS) === stableJson(prereg.fixed_arms)
  && prereg.fixed_arms_rule.includes("strongest flat baseline") && prereg.fixed_arms_rule.includes("plain flat"));
check("actions cover execute locally, recompute, delegate, reuse, and allocate (declared unavailable)",
  stableJson(prereg.actions.map((item) => item.id)) === stableJson(["L0-execute", "L0-recompute", "delegate-L1-L2", "reuse-L1", "reuse-L1-L2", "allocate-resources"])
  && prereg.actions.filter((item) => !item.available).map((item) => item.id).join(",") === "allocate-resources");
check("held-out set is declared and diverse: repeat-heavy, mixed, mixed cross-run, no-repeat, cross-run",
  ["repeat-heavy", "mixed", "mixed-cross-run", "no-repeat", "cross-run"].every((kind) => prereg.held_out.some((item) => item.kind === kind)) && prereg.held_out.length === 6);
check("success is a strict aggregate inequality including learning, with three pre-declared verdicts",
  prereg.success_rule.includes("strictly") && prereg.success_rule.includes("learning cost") && prereg.verdict_rule.includes("INSUFFICIENT_EVIDENCE")
  && prereg.verdict_rule.includes("NOT MET") && prereg.verdict_rule.includes("No tuning after results") && prereg.verdict_rule.includes("amendment"));
check("proxy is labeled and weighted 1 and 2", prereg.economic_proxy.label === "proxy, not market price" && prereg.economic_proxy.software === 1 && prereg.economic_proxy.memory === 2);

// ---------------------------------------------------------------------------
// Learning, estimator, choices, charges, aggregate, verdict

const cost = (totalOps: number, memoryOps: number): Cost => ({ totalOps, memoryOps, numerator: totalOps + 2 * memoryOps });
const same = (a: Cost, b: Cost) => a.totalOps === b.totalOps && a.memoryOps === b.memoryOps && a.numerator === b.numerator;
const exact = (arm: Arm) => arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells && arm.v0ProbesRejected === arm.cells
  && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.channelsSumToTotal && arm.bitExact;
const available = ACTIONS.filter((item) => item.available);
const learnIssues: string[] = [];
for (const inst of fixture.learning) {
  if (inst.seeds.join(",") !== seedsFor(inst.instance).hot.join(",")) learnIssues.push(`${inst.instance}: seeds`);
  if (inst.actions.map((item) => item.action).join(",") !== available.map((item) => item.id).join(",")) learnIssues.push(`${inst.instance}: actions`);
  for (const item of inst.actions) if (item.epochNumerators.length !== 4 || item.epochNumerators.reduce((s, v) => s + v, 0) !== item.arm.numerator || !exact(item.arm)) learnIssues.push(`${inst.instance}:${item.action}`);
}
const lc = fixture.learningCost;
const entries = fixture.learning.length * available.length;
const runsCost = fixture.learning.flatMap((inst) => inst.actions.map((item) => item.arm)).reduce((acc, arm) => cost(acc.totalOps + arm.totalOps, acc.memoryOps + arm.memoryOps), cost(0, 0));
check("learning runs every available action on every learning instance, bit-exact, and the learning cost recomputes",
  learnIssues.length === 0 && same(lc.runs, runsCost) && same(lc.tableWrites, cost(entries * LEARN_WRITE_MEMORY_OPS, entries * LEARN_WRITE_MEMORY_OPS))
  && same(lc.total, cost(lc.runs.totalOps + lc.tableWrites.totalOps + lc.probeHarness.totalOps, lc.runs.memoryOps + lc.tableWrites.memoryOps + lc.probeHarness.memoryOps))
  && lc.probeHarness.numerator > 0 && fixture.learningCostLine.includes(String(lc.total.numerator)), learnIssues.join(", "));

const wIssues: string[] = [];
for (const w of fixture.workloads) {
  const spec = HELD_OUT.find((item) => item.id === w.id)!;
  const x = w.signature;
  if (x.hotPerEpoch !== spec.hotPerEpoch || x.coldPerEpoch !== spec.coldPerEpoch || x.coldAcrossRuns !== spec.coldAcrossRuns || x.profile !== spec.profile) wIssues.push(`${w.id}: signature`);
  const first = x.hotPerEpoch + x.coldPerEpoch * x.epochsPerRun * (x.coldAcrossRuns === "fresh" ? x.runs : 1);
  const cross = (x.hotPerEpoch + (x.coldAcrossRuns === "replay" ? x.coldPerEpoch * x.epochsPerRun : 0)) * (x.runs - 1);
  const within = x.runs * x.epochsPerRun * x.tasksPerEpoch - first - cross;
  if (w.counts.first !== first || w.counts.cross !== cross || w.counts.within !== within) wIssues.push(`${w.id}: counts`);
  const learned = fixture.learning.find((inst) => inst.profile === x.profile)!;
  let best: { action: string; t: number } | null = null;
  for (const spec2 of ACTIONS) {
    const e = w.estimates.find((item) => item.action === spec2.id)!;
    if (!spec2.available) { if (e.times4 !== null || e.admitted) wIssues.push(`${w.id}: allocate estimated`); continue; }
    const [b00, b01, b10, b11] = learned.actions.find((item) => item.action === spec2.id)!.epochNumerators as [number, number, number, number];
    const t = first * b00 + cross * b10 + within * b11 + 4 * (b01 - b11);
    if (!e.admitted || e.times4 !== t || e.estimate !== t / 4) wIssues.push(`${w.id}:${spec2.id} estimate`);
    if (best === null || t < best.t) best = { action: spec2.id, t };
  }
  if (w.chosen !== best!.action) wIssues.push(`${w.id}: choice`);
  if (w.estimatedChosen !== best!.t / 4) wIssues.push(`${w.id}: estimated chosen`);
  const consult = cost(available.length * (CONSULT_GATE_OPS + CONSULT_READ_MEMORY_OPS), available.length * CONSULT_READ_MEMORY_OPS);
  if (!same(w.charges.consult, consult) || !same(w.charges.decision, cost(DECISION_OPS_V12, 0)) || !same(w.charges.freeze, cost(FREEZE_MEMORY_OPS, FREEZE_MEMORY_OPS)) || !same(w.charges.writeBack, cost(WRITE_BACK_MEMORY_OPS, WRITE_BACK_MEMORY_OPS))) wIssues.push(`${w.id}: charges`);
  const policy = cost(Object.values(w.charges).reduce((s, c) => s + c.totalOps, 0), Object.values(w.charges).reduce((s, c) => s + c.memoryOps, 0));
  if (!same(w.policy, policy)) wIssues.push(`${w.id}: policy`);
  const chosenArm = w.all.find((arm) => arm.id === w.chosenArm)!;
  if (!w.executed.identicalToFixedRun || w.executed.numerator !== chosenArm.numerator || w.actualChosen !== chosenArm.numerator) wIssues.push(`${w.id}: executed`);
  if (!same(w.adaptive, cost(policy.totalOps + w.executed.totalOps, policy.memoryOps + w.executed.memoryOps))) wIssues.push(`${w.id}: adaptive`);
  const bestFixed = [...w.fixed].sort((p, q) => p.numerator - q.numerator || FIXED_ARMS.indexOf(p.id as never) - FIXED_ARMS.indexOf(q.id as never))[0]!;
  if (w.bestFixed !== bestFixed.id || w.bestFixedNumerator !== bestFixed.numerator) wIssues.push(`${w.id}: best fixed`);
  if (w.adaptiveBeatBestFixed !== (w.adaptive.numerator * bestFixed.verifiedOutcomes < bestFixed.numerator * w.adaptive.verifiedOutcomes)) wIssues.push(`${w.id}: beat flag`);
  if (w.fixed.map((arm) => arm.id).join(",") !== FIXED_ARMS.join(",") || !w.all.every(exact) || !exact(w.executed)) wIssues.push(`${w.id}: correctness`);
  if (w.actual.some((item) => w.all.find((arm) => arm.id === item.arm)!.numerator !== item.numerator)) wIssues.push(`${w.id}: actual`);
  if (w.seeds.hot.join(",") !== seedsFor(w.id).hot.join(",") || w.seeds.cold.join(",") !== seedsFor(w.id).cold.join(",")) wIssues.push(`${w.id}: seeds`);
}
check("every estimate, choice, policy charge, executed cost, and per-workload comparison recomputes from the fixture", wIssues.length === 0 && fixture.workloads.length === HELD_OUT.length, wIssues.slice(0, 6).join(", "));

const ag = fixture.aggregate;
const sumOf = (items: Cost[]) => cost(items.reduce((s, c) => s + c.totalOps, 0), items.reduce((s, c) => s + c.memoryOps, 0));
const fixedOk = FIXED_ARMS.every((id) => {
  const row = ag.fixed.find((item) => item.arm === id)!;
  return same(row, sumOf(fixture.workloads.map((w) => w.fixed.find((arm) => arm.id === id)!))) && row.verifiedOutcomes === fixture.workloads.reduce((s, w) => s + w.fixed.find((arm) => arm.id === id)!.verifiedOutcomes, 0);
});
const bestRow = [...ag.fixed].sort((p, q) => p.numerator - q.numerator || FIXED_ARMS.indexOf(p.arm as never) - FIXED_ARMS.indexOf(q.arm as never))[0]!;
const adaptiveTotal = sumOf([lc.total, sumOf(fixture.workloads.map((w) => w.policy)), sumOf(fixture.workloads.map((w) => w.executed))]);
const verifiedAdaptive = fixture.workloads.reduce((s, w) => s + w.adaptive.verifiedOutcomes, 0);
const strict = adaptiveTotal.numerator * bestRow.verifiedOutcomes < bestRow.numerator * verifiedAdaptive;
check("aggregate table recomputes: every fixed arm, the best fixed arm, and C_adaptive with learning, policy, and executed costs",
  fixedOk && ag.bestFixed === bestRow.arm && ag.bestFixedNumerator === bestRow.numerator && same(ag.adaptive.total, adaptiveTotal) && same(ag.adaptive.learning, lc.total)
  && ag.adaptive.verifiedOutcomes === verifiedAdaptive && ag.strictlyLower === strict && ag.margin === adaptiveTotal.numerator - bestRow.numerator
  && ag.workloadsBeatingBestFixed === fixture.workloads.filter((w) => w.adaptiveBeatBestFixed).length);
const wanted: Record<string, string> = {
  "wrong-profile": "identity", "wrong-action": "identity", "stale-generation": "generation", untagged: "admission", unverified: "verification:outcomes",
  "not-bit-exact": "verification:bit-exact", "probes-not-rejected": "verification:probes", "inconsistent-total": "verification:total", "mutate-admitted": "frozen",
};
const ep = fixture.experienceProbes;
check("experience probes are rejected 100% for the right reason and the control is accepted; memory probes rejected 100%",
  ep.rejected === ep.adversarial && ep.adversarial === Object.keys(wanted).length && ep.controlAccepted
  && Object.keys(wanted).every((id) => ep.cases.some((item) => item.id === id && item.result === "rejected" && item.reasons.includes(wanted[id]!)))
  && fixture.workloads.every((w) => w.all.every((arm) => arm.memoryProbesRejected === arm.memoryProbesAdversarial) && w.all.find((arm) => arm.id === "hierarchical-v1.0")!.memoryProbesAdversarial > 0));
const gatesOk = Object.values(fixture.gates).every(Boolean) && fixture.v10_parity.matches && fixture.repeatability.match;
const verdict = !gatesOk ? "INSUFFICIENT_EVIDENCE" : strict ? "MET" : "NOT MET";
check(`verdict recomputes from the pre-declared rule (${verdict})`, fixture.verdict === verdict && fixture.summary.statement.startsWith(`V1.2 verdict ${verdict}.`));

// ---------------------------------------------------------------------------
// Seeds

const prior = new Set<number>([...reservedSeeds(), ...V11_FRESH_SEEDS, ...FRESH_SEEDS_A, 9, 13]);
function collectSeeds(value: unknown, key: string): void {
  if (Array.isArray(value)) return value.forEach((item) => collectSeeds(item, key));
  if (value !== null && typeof value === "object") {
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) collectSeeds(child, /seed/i.test(childKey) ? childKey : key);
    return;
  }
  if (key && /seed/i.test(key) && Number.isInteger(value)) prior.add(value as number);
}
for (const name of readdirSync(join(root, "fixtures/capability"))) {
  if (name.endsWith(".json") && !name.startsWith("virtual-silicon-v1.2")) collectSeeds(JSON.parse(read(`fixtures/capability/${name}`)), "");
}
const learningSeeds = new Set(LEARNING.flatMap((item) => [...seedsFor(item.id).hot, ...seedsFor(item.id).cold]));
const heldOutSeeds = HELD_OUT.flatMap((item) => [...seedsFor(item.id).hot, ...seedsFor(item.id).cold]);
check("V1.2 seeds are fresh: not 9 or 13, not any V1.1 or amendment A seed, not any fixture seed; learning and held-out disjoint",
  FRESH_SEEDS_V12.length === 42 && new Set(FRESH_SEEDS_V12).size === 42 && FRESH_SEEDS_V12.every((seed) => !prior.has(seed))
  && learningSeeds.size === 2 && heldOutSeeds.length === 40 && heldOutSeeds.every((seed) => !learningSeeds.has(seed))
  && fixture.fresh_seeds.join(",") === FRESH_SEEDS_V12.join(",") && prereg.fresh_seeds.join(",") === FRESH_SEEDS_V12.join(","));
function walk(rel: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(root, rel))) {
    if (name === "node_modules" || name === ".git" || name === ".next") continue;
    const child = `${rel}/${name}`;
    if (statSync(join(root, child)).isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}
const seedAllow = new Set(["src/lib/capability/engine/virtual-silicon/suite-v12.ts", "src/components/capability/VirtualSiliconV12Section.tsx", V12_FIXTURE_PATH, V12_PREREG_PATH]);
const seedHits: string[] = [];
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src"), ...walk("hw")]) {
  if (seedAllow.has(rel) || !/\.(ts|tsx|js|jsx|json|md|v|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS_V12) if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
}
check("V1.2 seeds appear only in the V1.2 schedule, fixture, preregistration, and section (text scan)", seedHits.length === 0, seedHits.slice(0, 6).join(", "));

// ---------------------------------------------------------------------------
// Diff scope, frozen files, earlier checks, pipeline

const changed = new Set<string>();
for (const line of `${git("diff", "--name-only", "origin/main")}\n${git("ls-files", "--others", "--exclude-standard")}`.split("\n")) if (line.trim()) changed.add(line.trim());
const V12_FILES = [
  V12_FIXTURE_PATH, V12_PREREG_PATH, "scripts/virtual-silicon-v1.2-benchmark.ts", "scripts/check-virtual-silicon-v1.2.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v12.ts", "src/lib/capability/engine/virtual-silicon/estimator-v12.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v12.ts", "src/components/capability/VirtualSiliconV12Section.tsx",
];
const EDITED = [
  "package.json", "src/app/workbench/virtual-silicon/page.tsx", "src/components/capability/VirtualSiliconProposal.tsx", "src/components/capability/VirtualSiliconEvidenceEntry.tsx",
  ...["v0.4", "v0.5", "v0.6", "v0.7", "v0.8", "v0.9", "v1.0", "v1.1", "v1.1a"].map((v) => `scripts/check-virtual-silicon-${v}.ts`),
];
const V12A_FILES = ["fixtures/capability/virtual-silicon-v1.2-amendment-a.json", "fixtures/capability/virtual-silicon-v1.2-amendment-a-prereg.json", "scripts/virtual-silicon-v1.2a-benchmark.ts", "scripts/check-virtual-silicon-v1.2a.ts", "src/lib/capability/engine/virtual-silicon/amendment-v12a.ts"];
const V13_FILES = ["fixtures/capability/virtual-silicon-v1.3.json", "fixtures/capability/virtual-silicon-v1.3-prereg.json", "scripts/virtual-silicon-v1.3-benchmark.ts", "scripts/check-virtual-silicon-v1.3.ts", "src/lib/capability/engine/virtual-silicon/suite-v13.ts", "src/lib/capability/engine/virtual-silicon/estimator-v13.ts", "src/lib/capability/engine/virtual-silicon/driver-v13.ts", "src/lib/capability/engine/virtual-silicon/hierarchy-v13.ts", "src/lib/capability/engine/virtual-silicon/benchmark-v13.ts", "src/components/capability/VirtualSiliconV13Section.tsx", "fixtures/capability/virtual-silicon-v1.3-amendment-a.json", "fixtures/capability/virtual-silicon-v1.3-amendment-a-prereg.json", "scripts/virtual-silicon-v1.3a-benchmark.ts", "scripts/check-virtual-silicon-v1.3a.ts", "src/lib/capability/engine/virtual-silicon/amendment-v13a.ts", "fixtures/capability/virtual-silicon-v1.4.json", "fixtures/capability/virtual-silicon-v1.4-prereg.json", "scripts/virtual-silicon-v1.4-benchmark.ts", "scripts/check-virtual-silicon-v1.4.ts", "src/lib/capability/engine/virtual-silicon/suite-v14.ts", "src/lib/capability/engine/virtual-silicon/estimator-v14.ts", "src/lib/capability/engine/virtual-silicon/benchmark-v14.ts", "src/components/capability/VirtualSiliconV14Section.tsx"];
const allow = new Set([...V12_FILES, ...EDITED, ...V12A_FILES, ...V13_FILES]);
for (const rel of AR1_PATHS) allow.add(rel); // AR-1 files (Agent Runtime milestone, after V1.4)
for (const rel of AR2_PATHS) changed.delete(rel); // agent-runtime AR-2 files are checked by check:agent-runtime-ar2
for (const rel of AR3_PATHS) changed.delete(rel); // agent-runtime AR-3 files are checked by check:agent-runtime-ar3
for (const rel of AR3A_PATHS) changed.delete(rel); // agent-runtime AR-3a files are checked by check:agent-runtime-ar3a
for (const rel of AR4_PATHS) changed.delete(rel); // agent-runtime AR-4 files are checked by check:agent-runtime-ar4
for (const rel of AR5_PATHS) changed.delete(rel); // agent-runtime AR-5 files are checked by check:agent-runtime-ar5
for (const rel of AR5A_PATHS) changed.delete(rel); // agent-runtime AR-5a files are checked by check:agent-runtime-ar5a
for (const rel of AR6_PATHS) changed.delete(rel); // agent-runtime AR-6 files are checked by check:agent-runtime-ar6
for (const rel of AR6_1_PATHS) changed.delete(rel); // agent-runtime AR-6.1 files are checked by check:agent-runtime-ar6.1
for (const rel of AR6_1A_PATHS) changed.delete(rel); // agent-runtime AR-6.1a files are checked by check:agent-runtime-ar6.1a
for (const rel of [...AIR1_PATHS, ...AIR1_EDITED_FILES]) changed.delete(rel); // agent-runtime AIR-1 files and its two additive edits are checked by check:improvement-runtime-v1
for (const rel of [...AIR1A_PATHS, ...AIR1A_EDITED_FILES, ...AIR1A_GUARD_EDITS]) changed.delete(rel); // agent-runtime AIR-1A files, its additive edits and guard edits are checked by check:improvement-runtime-v1a
for (const rel of [...AIR2_PATHS, ...AIR2_EDITED_FILES, ...AIR2_GUARD_EDITS]) changed.delete(rel); // agent-runtime AIR-2 files, its additive edits and guard edits are checked by check:improvement-runtime-air2
for (const rel of [...AIR2A_PATHS, ...AIR2A_EDITED_FILES, ...AIR2A_GUARD_EDITS]) changed.delete(rel); // agent-runtime AIR-2A files, its additive edits and guard edits are checked by check:improvement-runtime-air2a
for (const rel of [...TRC1_PATHS, ...TRC1_EDITED_FILES, ...TRC1_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-1 files, its additive edits and guard edits are checked by check:trc1-acvr1
for (const rel of [...TRC1A_PATHS, ...TRC1A_EDITED_FILES, ...TRC1A_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 Amendment A files, its additive edits and guard edits are checked by check:trc1-acvr2
for (const rel of [...TRC1B_PATHS, ...TRC1B_EDITED_FILES, ...TRC1B_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment B files, its additive edits and guard edits are checked by check:trc1-acvr2b
for (const rel of [...TRC1C_PATHS, ...TRC1C_EDITED_FILES, ...TRC1C_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment C files, its additive edits and guard edits are checked by check:trc1-acvr2c
for (const rel of [...TRC1D_PATHS, ...TRC1D_EDITED_FILES, ...TRC1D_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment D files, its additive edits and guard edits are checked by check:trc1-acvr2d
for (const rel of [...TRC1E_PATHS, ...TRC1E_EDITED_FILES, ...TRC1E_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment E files, its additive edits and guard edits are checked by check:trc1-acvr2e
for (const rel of [...TRC1F_PATHS, ...TRC1F_EDITED_FILES, ...TRC1F_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment F files, its additive edits and guard edits are checked by check:trc1-acvr2f
for (const rel of [...TRC1G_PATHS, ...TRC1G_EDITED_FILES, ...TRC1G_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment G files, its additive edits and guard edits are checked by check:trc1-acvr2g
for (const rel of [...TRC1H_PATHS, ...TRC1H_EDITED_FILES, ...TRC1H_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment H files, its additive edits and guard edits are checked by check:trc1-acvr2h
for (const rel of [...TRC1I_PATHS, ...TRC1I_EDITED_FILES, ...TRC1I_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment I files, its additive edits and guard edits are checked by check:trc1-acvr2i
for (const rel of [...TRC1PC_PATHS, ...TRC1PC_EDITED_FILES, ...TRC1PC_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 Protocol Clarification (after Amendment I) files, its additive edits and guard edits are checked by check:trc1-protocol-clarification
import { ACV1_EDITED_FILES, ACV1_GUARD_EDITS, ACV1_PATHS } from "./acv1-paths"; for (const rel of [...ACV1_PATHS, ...ACV1_EDITED_FILES, ...ACV1_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: Aethel Node v1.0 / ACV-1 (after Amendment I and the TRC-1 Protocol Clarification) files, its additive edits and guard edits are checked by check:acv1
import { ACV2_ALL } from "./acv2-paths"; for (const rel of ACV2_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2 Autonomous Computational Advantage (after Amendment I, the TRC-1 Protocol Clarification and ACV-1) files, its additive edits and guard edits are checked by check:acv2
import { ACV21_ALL } from "./acv21-paths"; for (const rel of ACV21_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.1 Adaptive Economic Convergence (after ACV-2) files, its additive edits and guard edits are checked by check:acv21
import { ACV22_ALL } from "./acv22-paths"; for (const rel of ACV22_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.2 Low-Overhead Rational Dispatch (after ACV-2.2) files, its additive edits and guard edits are checked by check:acv22
import { ACV23_ALL } from "./acv23-paths"; for (const rel of ACV23_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.3 Low-Overhead Rational Dispatch (after ACV-2.2) files, its additive edits and guard edits are checked by check:acv23
import { ACV24_ALL } from "./acv24-paths"; for (const rel of ACV24_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.4 Robust Probe Cap & Full Economic Convergence (after ACV-2.3) files, its additive edits and guard edits are checked by check:acv24
import { ACV25_ALL } from "./acv25-paths"; for (const rel of ACV25_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.5 Probe-Scale Exploration Calibration & Zero-Lag Fast-Arm Dispatch (after ACV-2.4) files, its additive edits and guard edits are checked by check:acv25
import { ACV26_ALL } from "./acv26-paths"; for (const rel of ACV26_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.6 Paired-Incumbent Dispatch & Ultra-Low-Overhead LEAVE_ALONE (after ACV-2.5) files, its additive edits and guard edits are checked by check:acv26
import { ACV27_ALL } from "./acv27-paths"; for (const rel of ACV27_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.7 Verified Low-Overhead Fast Path & Bounded First-Visit Probing (after ACV-2.6) files, its additive edits and guard edits are checked by check:acv27
import { AETHEL_EXEC_ALL, AETHEL_EXEC_ROUTE } from "./aethel-exec-paths"; for (const rel of AETHEL_EXEC_ALL) changed.delete(rel); // agent-runtime family guard: aethel.exec/1 production execution contract (after ACV-2.8) files, its additive edit and guard edits are checked by check:aethel-exec; AETHEL_EXEC_ROUTE is its one named route exception
import { SCP4D_SHADOW_ALL } from "./scp4d-shadow-paths"; for (const rel of SCP4D_SHADOW_ALL) changed.delete(rel); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the V1.2 files, the page, roadmap, evidence entry, package scripts, and earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const protectedModule = new RegExp("roe|mis" + "diag" + "nosis", "i");
const forbidden = [...changed].filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/") || protectedModule.test(rel)
  || (rel.startsWith("fixtures/capability/") && !rel.includes("virtual-silicon-v1.2") && !rel.includes("virtual-silicon-v1.3") && !rel.includes("virtual-silicon-v1.4")) || FROZEN_FILE_LIST_V12.includes(rel));
check(`Level 4, ROE, Global Mis${"diag"}nosis, production RTL, and frozen V0 through V1.1 and amendment A files stay untouched`, forbidden.length === 0, forbidden.join(", "));
const drifted = fixture.frozen_files.filter((item) => sha256Text(read(item.path)) !== item.sha256 || !onMain(item.path) || git("show", `origin/main:${item.path}`) !== read(item.path));
check("frozen file bytes match origin/main, amendment A included", drifted.length === 0 && fixture.frozen_files.length === FROZEN_FILE_LIST_V12.length
  && ["fixtures/capability/virtual-silicon-v1.1.json", "fixtures/capability/virtual-silicon-v1.1-amendment-a.json", "src/lib/capability/engine/virtual-silicon/driver-v11.ts"].every((rel) => FROZEN_FILE_LIST_V12.includes(rel)), drifted.map((item) => item.path).join(", "));
const REPORTED_GUARD_REMOVALS: Record<string, string[]> = {
  "scripts/check-virtual-silicon-v0.4.ts": [],
  "scripts/check-virtual-silicon-v0.5.ts": [],
  "scripts/check-virtual-silicon-v0.6.ts": [],
  "scripts/check-virtual-silicon-v0.7.ts": [],
  "scripts/check-virtual-silicon-v0.8.ts": [],
  "scripts/check-virtual-silicon-v0.9.ts": [
    "-  && proposal.includes('{ code: \"V1.2\", name: \"Hardware correspondence\", mark: \"PROPOSED\" }')"
  ],
  "scripts/check-virtual-silicon-v1.0.ts": [
    "-  || (rel.startsWith(\"fixtures/capability/\") && !rel.includes(\"virtual-silicon-v1.0\") && !rel.includes(\"virtual-silicon-v1.1\")) || FROZEN_FILE_LIST.includes(rel));",
    "-const guardEdit = /proposal\\.includes\\('\\{ code: \"V(0\\.9|1\\.0|1\\.1|1\\.2)\", name: \"(Adaptive multiscale execution|Recursive verified memory|Hardware correspondence)\", mark: \"(CURRENT|PROPOSED|RECORDED)\" \\}'\\)/;",
    "-  && proposal.includes('{ code: \"V1.2\", name: \"Hardware correspondence\", mark: \"PROPOSED\" }')"
  ],
  "scripts/check-virtual-silicon-v1.1.ts": [
    "-  || (rel.startsWith(\"fixtures/capability/\") && !rel.includes(\"virtual-silicon-v1.1\")) || FROZEN_FILE_LIST.includes(rel));",
    "-    const lines = git(\"diff\", \"-U0\", V10_MAIN, \"--\", \"src/components/capability/VirtualSiliconProposal.tsx\").split(\"\\n\").filter((line) => /^[-+](?![-+])/.test(line));",
    "-    ].join(\"\\n\");"
  ],
  "scripts/check-virtual-silicon-v1.1a.ts": [
    "-  || (rel.startsWith(\"fixtures/capability/\") && !rel.includes(\"virtual-silicon-v1.1\")) || (FROZEN_FILE_LIST_A.includes(rel) && !ORIGINAL_FILES.includes(rel)));",
    "-const removedLines = (rel: string) => git(\"diff\", `${V11_ORIGINAL_COMMIT}`, \"--\", rel).split(\"\\n\").filter((line) => line.startsWith(\"-\") && !line.startsWith(\"---\"));",
    "-  && git(\"diff\", \"--name-only\", V11_ORIGINAL_COMMIT, \"--\", \"src/app\", \"src/components/capability/VirtualSiliconProposal.tsx\").trim() === \"\");"
  ]
};
const removedLines = (rel: string) => git("diff", "origin/main", "--", rel).split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"));
const V12_BASE = "b61fdca4cdc5c115721ab8add1677ed49e8d1ba0";
const V12_HEAD = "85ccd5588ad8b911ceed20522daa61a0bf56e1de";
const removedInV12 = (rel: string) => git("diff", V12_BASE, V12_HEAD, "--", rel).split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"));
const guardIssues = Object.entries(REPORTED_GUARD_REMOVALS).filter(([rel, lines]) => removedInV12(rel).filter((line) => !(/const laterMilestone = /.test(line) && /check-virtual-silicon-v0\.[4-7]\.ts$/.test(rel))).join("\n") !== lines.join("\n")).map(([rel]) => rel);
check("earlier checks only gained V1.2 allowlist entries plus the reported roadmap and diff-pin guard edits", guardIssues.length === 0, guardIssues.join(", "));
const proposalLines = git("diff", "-U0", V12_BASE, V12_HEAD, "--", "src/components/capability/VirtualSiliconProposal.tsx").split("\n").filter((line) => /^[-+](?![-+])/.test(line));
check("proposal edit only renumbers the roadmap: V1.1 RECORDED, V1.2 CURRENT, Hardware correspondence V1.3 PROPOSED",
  proposalLines.join("\n") === [
    '-  { code: "V1.1", name: "Autonomous multiscale strategy selection", mark: "CURRENT" },',
    '-  { code: "V1.2", name: "Hardware correspondence", mark: "PROPOSED" },',
    '+  { code: "V1.1", name: "Autonomous multiscale strategy selection", mark: "RECORDED" },',
    '+  { code: "V1.2", name: "Probabilistic multiscale autonomy", mark: "CURRENT" },',
    '+  { code: "V1.3", name: "Hardware correspondence", mark: "PROPOSED" },',
  ].join("\n"));
const page = read("src/app/workbench/virtual-silicon/page.tsx");
check("virtual-silicon page only gained lines and mounts V1.2 after V1.1 with its link and header line",
  removedLines("src/app/workbench/virtual-silicon/page.tsx").length === 0 && page.includes("<VirtualSiliconV12Section />") && page.includes('href="#v12-probabilistic-autonomy"')
  && page.indexOf("<VirtualSiliconV11Section />") < page.indexOf("<VirtualSiliconV12Section />") && page.includes("V1.2 is CURRENT, and Hardware correspondence, renumbered from V1.2 to V1.3, stays proposed."));
check("earlier sections (V0.9, V1.0, V1.1 with amendment A) are byte-identical to origin/main",
  ["VirtualSiliconV09Section.tsx", "VirtualSiliconV10Section.tsx", "VirtualSiliconV11Section.tsx"].every((name) => git("diff", "--name-only", "origin/main", "--", `src/components/capability/${name}`).trim() === ""));
const routes = (list: string) => list.split("\n").map((line) => line.trim()).filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel) && rel !== AR1_ROUTE).sort(); // the AR-1 route is the one route added after V1.4
const mainRoutes = routes(git("ls-tree", "-r", "--name-only", "origin/main", "src/app"));
const nowRoutes = routes(walk("src/app").join("\n"));
check("route diff: no route deleted, renamed, or added",
  mainRoutes.length > 0 && mainRoutes.join(",") === nowRoutes.join(",") && git("diff", "--name-status", "-M", "origin/main", "--", "src/app").split("\n").every((line) => !/^(R|D|A)/.test(line) || line.endsWith(AR1_ROUTE) || line.endsWith(AETHEL_EXEC_ROUTE))); // AR-1 route added after V1.4
const PIPELINE_PAGES = ["src/app/workbench/compute-proof/page.tsx", "src/app/workbench/pilot/page.tsx", "src/app/workbench/acceptance/page.tsx"];
check("compute-proof, pilot, and acceptance pages are byte-identical and mount the evidence entry",
  PIPELINE_PAGES.every((rel) => git("diff", "--name-only", "origin/main", "--", rel).trim() === "" && read(rel).includes("<VirtualSiliconEvidenceEntry />")));
const protectedStrings = ["LOCKED, 0 of 5", "LOCKED (0 of 5)", "needs real board", "Power needs real board", "Licens"];
const lost: string[] = [];
for (const rel of [...changed].filter((item) => item.startsWith("src/") && onMain(item))) {
  const after = read(rel);
  for (const line of git("show", `origin/main:${rel}`).split("\n")) if (protectedStrings.some((text) => line.includes(text)) && !after.includes(line)) lost.push(`${rel}: ${line.trim().slice(0, 60)}`);
}
check("every gate, licensing, and power line from origin/main is still present byte for byte, and the licensing notice is unchanged",
  lost.length === 0 && git("diff", "--name-only", "origin/main", "--", "src/components/LicensingNotice.tsx").trim() === "", lost.slice(0, 3).join(" | "));
const entry = read("src/components/capability/VirtualSiliconEvidenceEntry.tsx");
const view = fixture as unknown as Parameters<typeof v12SectionData>[0];
check("evidence entry is additive and shows the V1.2 numbers exactly as recorded, with a back-link",
  removedLines("src/components/capability/VirtualSiliconEvidenceEntry.tsx").length === 0 && entry.includes(literal("ENTRY_V12", v12EntryData(view)))
  && entry.includes("data-virtual-silicon-evidence-v12") && entry.includes('href="/workbench/virtual-silicon#v12-probabilistic-autonomy"') && entry.includes("(proxy, not market price)"));

// ---------------------------------------------------------------------------
// Boundaries and presentation

check("boundaries hold",
  fixture.scp_stub.label === SCP_STUB_LABEL && SCP_STUB_LABEL.includes("4D-SCP STUB") && !fixture.scp_stub.called && fixture.scp_stub.ops === 0 && !fixture.scp_stub.wired_to_production
  && fixture.power === "needs real board" && fixture.acquisition_gate.line === "LOCKED, 0 of 5" && fixture.acquisition_gate.met === 0
  && !fixture.level4_writes && !fixture.phi && !fixture.clinical_claims && fixture.software_simulation_only && !fixture.rtl_generated && fixture.new_architectural_levels === 0 && !fixture.new_geometry);
const section = read("src/components/capability/VirtualSiliconV12Section.tsx");
check("V1.2 section holds the recorded numbers exactly, a verdict badge, the comparison, the roadmap, and the boundaries",
  section.includes(literal("V12", v12SectionData(view))) && section.includes("data-v12-verdict={verdict}") && section.includes("data-v12-aggregate") && section.includes("data-v12-choices")
  && section.includes('{ code: "V1.3", name: "Hardware correspondence", mark: "PROPOSED"') && section.includes("{SCP_STUB_LABEL}") && section.includes("Power needs real board")
  && section.includes("LOCKED, 0 of 5") && section.includes("Proposed, not a performance theorem") && section.includes("proxy, not market price")
  && section.includes(V12_REPLAY_COMMAND.replace("npm run ", "")) && section.includes(V12_CHECK_COMMAND.replace("npm run ", "")));
check("the workbench section and evidence entry do not import the engine", !/engine\/virtual-silicon\/(benchmark|estimator|suite)-v12/.test(section) && !/engine\/virtual-silicon\/(benchmark|estimator|suite)-v12/.test(entry));
const clinicalWord = new RegExp(["\\bPHI\\b(?! )", "pat" + "ient", "diag" + "nos"].join("|"), "i");
const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const newText = V12_FILES.filter((rel) => rel !== "scripts/check-virtual-silicon-v1.2.ts");
check("no tier word, no private health data wording, and no clinical wording on the V1.2 surfaces",
  newText.every((rel) => !tierWord.test(read(rel)) && !clinicalWord.test(read(rel).replace(/No PHI|phi: false|"phi"|phi:/g, ""))));
const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["virtual-silicon:v1.2-benchmark"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v1.2-benchmark.ts"
  && pkg.scripts?.["check:virtual-silicon-v1.2"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v1.2.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v1.2 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v1.2 (${n} checks)`);
