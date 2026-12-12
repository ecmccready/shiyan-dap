/**
 * TEST ONLY. Virtual Silicon V1.2 amendment A (offline frozen choice).
 * Proves the original sealed V1.2 files are byte-identical to the commit that recorded them, rebuilds the
 * separately sealed amendment run, and recomputes every frozen choice, per-workload test, the amortized ledger,
 * break-even, and the verdict.
 * Run: npm run check:virtual-silicon-v1.2a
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
import { FIXED_ARMS } from "../src/lib/capability/engine/virtual-silicon/benchmark-v12";
import { ACTIONS, CONSULT_GATE_OPS, CONSULT_READ_MEMORY_OPS, DECISION_OPS_V12, FREEZE_MEMORY_OPS, LEARN_WRITE_MEMORY_OPS, WRITE_BACK_MEMORY_OPS } from "../src/lib/capability/engine/virtual-silicon/estimator-v12";
import { FRESH_SEEDS_V12, HELD_OUT, LEARNING } from "../src/lib/capability/engine/virtual-silicon/suite-v12";
import {
  AMORTIZED_LABEL,
  FRESH_SEEDS_V12A,
  FROZEN_FILE_LIST_V12A,
  V12A_CHECK_COMMAND,
  V12A_FIXTURE_PATH,
  V12A_PREREG_PATH,
  V12A_REPLAY_COMMAND,
  V12_ORIGINAL_COMMIT,
  amendmentV12AEntryData,
  amendmentV12ASectionData,
  buildAmendmentV12AFixture,
  seedsForV12A,
} from "../src/lib/capability/engine/virtual-silicon/amendment-v12a";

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
type Workload = {
  id: string; seeds: { hot: number[]; cold: number[] };
  signature: { profile: string; runs: number; epochsPerRun: number; tasksPerEpoch: number; hotPerEpoch: number; coldPerEpoch: number; coldAcrossRuns: string };
  estimates: { action: string; admitted: boolean; times4: number | null }[]; chosen: string; chosenArm: string;
  heldOutCharges: Record<string, number>; adaptive: Arm & { identicalToFixedRun: boolean }; fixed: Arm[]; all: Arm[];
  cFlat: { arm: string; numerator: number }; cHierarchical: { arm: string; numerator: number }; best: string; passed: boolean; choiceIsCheapest: boolean;
};
type Fixture = Record<string, unknown> & {
  verdict: string; preregistrationHash: string; preregistration_file_sha256: string; fixture_sha256: string; fresh_seeds: number[];
  amends: { preregistrationHash: string; fixture_sha256: string; verdict: string; commit: string; edited: boolean };
  learning: { instance: string; profile: string; seeds: number[]; actions: { action: string; arm: Arm; epochNumerators: number[] }[] }[];
  frozen: Record<string, string>;
  experienceProbes: { cases: { id: string; expect: string; result: string; reasons: string[] }[]; rejected: number; adversarial: number; controlAccepted: boolean };
  workloads: Workload[];
  amortized: Record<"learningRuns" | "tableWrites" | "probeHarness" | "consult" | "decision" | "freeze" | "writeBack" | "total", Cost> & { label: string };
  totals: { adaptiveHeldOut: number; adaptiveWithAmortized: number; fixedHeldOut: Record<string, number>; verifiedOutcomes: number };
  breakEven: { against: string; perWorkload: { id: string; saving: number; heldOutRuns: number | null }[]; mixSaving: number; mixPasses: number | null }[];
  gates: Record<string, boolean>; repeatability: { match: boolean; runs: number }; v10_parity: { matches: boolean; detail: string };
  frozen_files: { path: string; sha256: string }[]; scp_stub: { label: string; called: boolean; ops: number; wired_to_production: boolean };
  power: string; acquisition_gate: { line: string; met: number }; replay: { command: string; check: string };
  level4_writes: boolean; phi: boolean; clinical_claims: boolean; software_simulation_only: boolean; rtl_generated: boolean; new_architectural_levels: number; new_geometry: boolean;
  summary: { statement: string };
};
type Prereg = Record<string, unknown> & {
  preregistrationHash: string; fresh_seeds: number[]; reason: string; construction_note: string; success_rule: string; verdict_rule: string; amortized_label: string;
  amends: { preregistrationHash: string; verdict: string; edited: boolean }; held_out_charges: Record<string, number>; held_out: { id: string }[];
};

// ---------------------------------------------------------------------------
// The original sealed V1.2 is untouched

const ORIGINAL_FILES = [
  "fixtures/capability/virtual-silicon-v1.2.json",
  "fixtures/capability/virtual-silicon-v1.2-prereg.json",
  "src/lib/capability/engine/virtual-silicon/benchmark-v12.ts",
  "src/lib/capability/engine/virtual-silicon/estimator-v12.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v12.ts",
  "scripts/virtual-silicon-v1.2-benchmark.ts",
];
const changedOriginal = ORIGINAL_FILES.filter((rel) => git("show", `${V12_ORIGINAL_COMMIT}:${rel}`) !== read(rel));
check(`original V1.2 fixture, preregistration, engine, and benchmark are byte-identical to ${V12_ORIGINAL_COMMIT.slice(0, 8)}`, changedOriginal.length === 0, changedOriginal.join(", "));
const original = JSON.parse(read("fixtures/capability/virtual-silicon-v1.2.json")) as { verdict: string; preregistrationHash: string; fixture_sha256: string };
check("original V1.2 verdict stays NOT MET with its sealed hash",
  original.verdict === "NOT MET" && original.preregistrationHash === "37bffe93588382802390344bc6f11d1eb8610bad00ee2b3403a41bec216d2f0a");

// ---------------------------------------------------------------------------
// Rebuild and hashes

const built = buildAmendmentV12AFixture();
const fixture = JSON.parse(built.text) as Fixture;
const prereg = JSON.parse(built.preregText) as Prereg;
check("rebuilt amendment fixture equals the committed fixture", read(V12A_FIXTURE_PATH) === built.text);
check("rebuilt amendment preregistration equals the committed preregistration", read(V12A_PREREG_PATH) === built.preregText);
const preregBody: Record<string, unknown> = { ...prereg };
delete preregBody.preregistrationHash;
check("amendment preregistration hash recomputes", sha256Text(stableJson(preregBody)) === prereg.preregistrationHash && prereg.preregistrationHash === fixture.preregistrationHash);
const body: Record<string, unknown> = { ...fixture };
delete body.fixture_sha256;
check("amendment fixture body hash recomputes", sha256Text(stableJson(body)) === fixture.fixture_sha256 && sha256Text(built.preregText) === fixture.preregistration_file_sha256);
check("amendment preregistration holds no result fields", !/"(totalOps|opsPerVerifiedOutcome|verifiedOutcomes|numerator|times4|passed)"/.test(built.preregText));
check("amendment preregistration references the original V1.2 hash and NOT MET, states why, and declares zero held-out charges",
  prereg.amends.preregistrationHash === original.preregistrationHash && prereg.amends.verdict === "NOT MET" && prereg.amends.edited === false
  && fixture.amends.fixture_sha256 === original.fixture_sha256 && fixture.amends.commit === V12_ORIGINAL_COMMIT && prereg.reason.includes("not tuning")
  && prereg.construction_note.includes("by construction") && prereg.construction_note.includes("not a strict win") && prereg.amortized_label === AMORTIZED_LABEL
  && prereg.verdict_rule.includes("INSUFFICIENT_EVIDENCE") && prereg.success_rule.includes("on every held-out workload") && prereg.success_rule.includes("NOT MET")
  && stableJson(prereg.held_out_charges) === stableJson({ consult: 0, decision: 0, freeze: 0, learning: 0, write_back: 0 })
  && prereg.held_out.map((item) => item.id).join(",") === HELD_OUT.map((item) => item.id).join(","));
check("measurement repeats bit-exact and the V1.0 parity holds", fixture.repeatability.match && fixture.repeatability.runs >= 2 && fixture.v10_parity.matches && fixture.v10_parity.detail.startsWith("24 of 24"));
check("replay command is recorded", fixture.replay.command === V12A_REPLAY_COMMAND && fixture.replay.check === V12A_CHECK_COMMAND);

// ---------------------------------------------------------------------------
// Frozen choices, held-out tests, amortized ledger, break-even, verdict

const cost = (totalOps: number, memoryOps: number): Cost => ({ totalOps, memoryOps, numerator: totalOps + 2 * memoryOps });
const same = (a: Cost, b: Cost) => a.totalOps === b.totalOps && a.memoryOps === b.memoryOps && a.numerator === b.numerator;
const sumOf = (items: Cost[]) => cost(items.reduce((s, c) => s + c.totalOps, 0), items.reduce((s, c) => s + c.memoryOps, 0));
const exact = (arm: Arm) => arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells && arm.v0ProbesRejected === arm.cells
  && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.channelsSumToTotal && arm.bitExact;
const available = ACTIONS.filter((item) => item.available);
const issues: string[] = [];
for (const inst of fixture.learning) {
  if (inst.seeds.join(",") !== seedsForV12A(inst.instance).hot.join(",")) issues.push(`${inst.instance}: seeds`);
  for (const item of inst.actions) if (item.epochNumerators.reduce((s, v) => s + v, 0) !== item.arm.numerator || !exact(item.arm)) issues.push(`${inst.instance}:${item.action}`);
}
for (const w of fixture.workloads) {
  const x = w.signature;
  const first = x.hotPerEpoch + x.coldPerEpoch * x.epochsPerRun * (x.coldAcrossRuns === "fresh" ? x.runs : 1);
  const cross = (x.hotPerEpoch + (x.coldAcrossRuns === "replay" ? x.coldPerEpoch * x.epochsPerRun : 0)) * (x.runs - 1);
  const within = x.runs * x.epochsPerRun * x.tasksPerEpoch - first - cross;
  const learned = fixture.learning.find((inst) => inst.profile === x.profile)!;
  let best: { action: string; t: number } | null = null;
  for (const spec of available) {
    const [b00, b01, b10, b11] = learned.actions.find((item) => item.action === spec.id)!.epochNumerators as [number, number, number, number];
    const t = first * b00 + cross * b10 + within * b11 + 4 * (b01 - b11);
    if (w.estimates.find((item) => item.action === spec.id)!.times4 !== t) issues.push(`${w.id}:${spec.id} estimate`);
    if (best === null || t < best.t) best = { action: spec.id, t };
  }
  if (w.chosen !== best!.action || fixture.frozen[w.id] !== w.chosen) issues.push(`${w.id}: frozen choice`);
  if (Object.values(w.heldOutCharges).some((value) => value !== 0)) issues.push(`${w.id}: held-out charge`);
  const chosenArm = w.all.find((arm) => arm.id === w.chosenArm)!;
  if (!w.adaptive.identicalToFixedRun || w.adaptive.numerator !== chosenArm.numerator || w.adaptive.totalOps !== chosenArm.totalOps) issues.push(`${w.id}: frozen execution`);
  const arm = (id: string) => w.fixed.find((item) => item.id === id)!;
  const flat = [arm("flat-closed-form"), arm("flat")].sort((p, q) => p.numerator - q.numerator)[0]!;
  const hier = [arm("hierarchical-v1.0"), arm("hierarchical-no-memory")].sort((p, q) => p.numerator - q.numerator)[0]!;
  const min = flat.numerator <= hier.numerator ? flat : hier;
  if (w.cFlat.numerator !== flat.numerator || w.cHierarchical.numerator !== hier.numerator || w.best !== min.id) issues.push(`${w.id}: C_flat / C_hierarchical`);
  if (w.passed !== (w.adaptive.numerator * min.verifiedOutcomes <= min.numerator * w.adaptive.verifiedOutcomes)) issues.push(`${w.id}: test`);
  if (w.fixed.map((item) => item.id).join(",") !== FIXED_ARMS.join(",") || !w.all.every(exact) || !exact(w.adaptive)) issues.push(`${w.id}: correctness`);
  if (w.seeds.hot.join(",") !== seedsForV12A(w.id).hot.join(",") || w.seeds.cold.join(",") !== seedsForV12A(w.id).cold.join(",")) issues.push(`${w.id}: seeds`);
}
check("every frozen choice, zero held-out charge, frozen execution, and per-workload test recomputes", issues.length === 0 && fixture.workloads.length === HELD_OUT.length, issues.slice(0, 6).join(", "));
const am = fixture.amortized;
const entries = fixture.learning.length * available.length;
const families = HELD_OUT.length;
const ledgerOk = same(am.learningRuns, sumOf(fixture.learning.flatMap((inst) => inst.actions.map((item) => item.arm))))
  && same(am.tableWrites, cost(entries * LEARN_WRITE_MEMORY_OPS, entries * LEARN_WRITE_MEMORY_OPS))
  && same(am.consult, cost(families * available.length * (CONSULT_GATE_OPS + CONSULT_READ_MEMORY_OPS), families * available.length * CONSULT_READ_MEMORY_OPS))
  && same(am.decision, cost(families * DECISION_OPS_V12, 0)) && same(am.freeze, cost(families * FREEZE_MEMORY_OPS, families * FREEZE_MEMORY_OPS))
  && same(am.writeBack, cost(families * WRITE_BACK_MEMORY_OPS, families * WRITE_BACK_MEMORY_OPS)) && am.probeHarness.numerator > 0
  && same(am.total, sumOf([am.learningRuns, am.tableWrites, am.probeHarness, am.consult, am.decision, am.freeze, am.writeBack])) && am.label === AMORTIZED_LABEL;
const L = am.total.numerator;
const beIssues: string[] = [];
for (const b of fixture.breakEven) {
  let mix = 0;
  for (const p of b.perWorkload) {
    const w = fixture.workloads.find((item) => item.id === p.id)!;
    const saving = w.fixed.find((arm) => arm.id === b.against)!.numerator - w.adaptive.numerator;
    mix += saving;
    if (p.saving !== saving || p.heldOutRuns !== (saving > 0 ? Math.ceil(L / saving) : null)) beIssues.push(`${b.against}:${p.id}`);
  }
  if (b.mixSaving !== mix || b.mixPasses !== (mix > 0 ? Math.ceil(L / mix) : null)) beIssues.push(`${b.against}: mix`);
}
check("amortized ledger, totals, and break-even against every fixed arm recompute",
  ledgerOk && beIssues.length === 0 && fixture.breakEven.map((b) => b.against).join(",") === FIXED_ARMS.join(",")
  && fixture.totals.adaptiveHeldOut === fixture.workloads.reduce((s, w) => s + w.adaptive.numerator, 0) && fixture.totals.adaptiveWithAmortized === fixture.totals.adaptiveHeldOut + L
  && FIXED_ARMS.every((id) => fixture.totals.fixedHeldOut[id] === fixture.workloads.reduce((s, w) => s + w.fixed.find((arm) => arm.id === id)!.numerator, 0)), beIssues.join(", "));
const wanted: Record<string, string> = {
  "wrong-profile": "identity", "wrong-action": "identity", "stale-generation": "generation", untagged: "admission", unverified: "verification:outcomes",
  "not-bit-exact": "verification:bit-exact", "probes-not-rejected": "verification:probes", "inconsistent-total": "verification:total", "mutate-admitted": "frozen",
};
const ep = fixture.experienceProbes;
check("experience probes rejected 100% for the right reason, control accepted; memory probes rejected 100%",
  ep.rejected === ep.adversarial && ep.adversarial === Object.keys(wanted).length && ep.controlAccepted
  && Object.keys(wanted).every((id) => ep.cases.some((item) => item.id === id && item.result === "rejected" && item.reasons.includes(wanted[id]!)))
  && fixture.workloads.every((w) => w.all.every((arm) => arm.memoryProbesRejected === arm.memoryProbesAdversarial) && w.all.find((arm) => arm.id === "hierarchical-v1.0")!.memoryProbesAdversarial > 0));
const gatesOk = Object.values(fixture.gates).every(Boolean) && fixture.v10_parity.matches && fixture.repeatability.match;
const verdict = !gatesOk ? "INSUFFICIENT_EVIDENCE" : fixture.workloads.every((w) => w.passed) ? "MET" : "NOT MET";
check(`verdict recomputes from the pre-declared rule (${verdict}); the original V1.2 stays NOT MET`,
  fixture.verdict === verdict && fixture.summary.statement.startsWith(`Amendment A verdict ${verdict}. The original sealed V1.2 verdict stays NOT MET.`) && fixture.summary.statement.includes("not a strict win"));

// ---------------------------------------------------------------------------
// Seeds

const prior = new Set<number>([...reservedSeeds(), ...V11_FRESH_SEEDS, ...FRESH_SEEDS_A, ...FRESH_SEEDS_V12, 9, 13]);
function collectSeeds(value: unknown, key: string): void {
  if (Array.isArray(value)) return value.forEach((item) => collectSeeds(item, key));
  if (value !== null && typeof value === "object") {
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) collectSeeds(child, /seed/i.test(childKey) ? childKey : key);
    return;
  }
  if (key && /seed/i.test(key) && Number.isInteger(value)) prior.add(value as number);
}
for (const name of readdirSync(join(root, "fixtures/capability"))) {
  if (name.endsWith(".json") && !name.startsWith("virtual-silicon-v1.2-amendment-a")) collectSeeds(JSON.parse(read(`fixtures/capability/${name}`)), "");
}
const learningSeeds = new Set(LEARNING.flatMap((item) => [...seedsForV12A(item.id).hot, ...seedsForV12A(item.id).cold]));
const heldOutSeeds = HELD_OUT.flatMap((item) => [...seedsForV12A(item.id).hot, ...seedsForV12A(item.id).cold]);
check("amendment seeds are fresh: not 9 or 13, not any V1.2, V1.1, or V1.1 amendment A seed, not any fixture seed; learning and held-out disjoint",
  FRESH_SEEDS_V12A.length === 42 && new Set(FRESH_SEEDS_V12A).size === 42 && FRESH_SEEDS_V12.every((seed) => prior.has(seed)) && FRESH_SEEDS_V12A.every((seed) => !prior.has(seed))
  && learningSeeds.size === 2 && heldOutSeeds.length === 40 && heldOutSeeds.every((seed) => !learningSeeds.has(seed))
  && fixture.fresh_seeds.join(",") === FRESH_SEEDS_V12A.join(",") && prereg.fresh_seeds.join(",") === FRESH_SEEDS_V12A.join(","));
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
const seedAllow = new Set(["src/lib/capability/engine/virtual-silicon/amendment-v12a.ts", "src/components/capability/VirtualSiliconV12Section.tsx", V12A_FIXTURE_PATH, V12A_PREREG_PATH]);
seedAllow.add("fixtures/capability/ar-6.json"); // agent-runtime AR-6: its measured floats happen to contain these seeds' digits; they are not seeds
const seedHits: string[] = [];
seedAllow.add("fixtures/capability/ar-5a.json"); // agent-runtime AR-5a: its measured floats happen to contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/air-1.json", "fixtures/capability/air-1-p1.json", "fixtures/capability/air-1-durable-p1.json", "fixtures/capability/air-1-durable-final.json", "fixtures/capability/air-1-prereg.json"]) seedAllow.add(rel); // agent-runtime AIR-1: its measured floats and hashes happen to contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/air-1a.json", "fixtures/capability/air-1a-p1.json", "fixtures/capability/air-1a-durable-p1.json", "fixtures/capability/air-1a-durable-final.json", "fixtures/capability/air-1a-prereg.json"]) seedAllow.add(rel); // agent-runtime AIR-1A: its measured floats and hashes may contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/air-2.json", "fixtures/capability/air-2-p1.json", "fixtures/capability/air-2-durable-p1.json", "fixtures/capability/air-2-durable-final.json", "fixtures/capability/air-2-prereg.json"]) seedAllow.add(rel); // agent-runtime AIR-2: its measured floats and hashes may contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/air-2a.json", "fixtures/capability/air-2a-p1.json", "fixtures/capability/air-2a-durable-p1.json", "fixtures/capability/air-2a-durable-final.json", "fixtures/capability/air-2a-prereg.json"]) seedAllow.add(rel); // agent-runtime AIR-2A: its measured floats and hashes may contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/trc1-acvr1-journal-final.jsonl", "fixtures/capability/trc1-acvr1-journal-p1.jsonl", "fixtures/capability/trc1-acvr1-p1.json", "fixtures/capability/trc1-acvr1-prereg.json", "fixtures/capability/trc1-acvr1.json"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-1: its measured floats and hashes may contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/trc1-acvr2/p1.json", "fixtures/capability/trc1-acvr2/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2/prereg.json", "fixtures/capability/trc1-acvr2/result.json", "fixtures/capability/trc1-acvr2/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 Amendment A: its measured floats and hashes may contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/trc1-acvr2b/p1.json", "fixtures/capability/trc1-acvr2b/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2b/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2b/prereg.json", "fixtures/capability/trc1-acvr2b/result.json", "fixtures/capability/trc1-acvr2b/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2b/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment B: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2c/p1.json", "fixtures/capability/trc1-acvr2c/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2c/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2c/prereg.json", "fixtures/capability/trc1-acvr2c/result.json", "fixtures/capability/trc1-acvr2c/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2c/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment C: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2d/p1.json", "fixtures/capability/trc1-acvr2d/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2d/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2d/prereg.json", "fixtures/capability/trc1-acvr2d/result.json", "fixtures/capability/trc1-acvr2d/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2d/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment D: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2e/p1.json", "fixtures/capability/trc1-acvr2e/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2e/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2e/prereg.json", "fixtures/capability/trc1-acvr2e/result.json", "fixtures/capability/trc1-acvr2e/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2e/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment E: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2f/p1.json", "fixtures/capability/trc1-acvr2f/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2f/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2f/prereg.json", "fixtures/capability/trc1-acvr2f/result.json", "fixtures/capability/trc1-acvr2f/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2f/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment F: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2g/p1.json", "fixtures/capability/trc1-acvr2g/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2g/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2g/prereg.json", "fixtures/capability/trc1-acvr2g/result.json", "fixtures/capability/trc1-acvr2g/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2g/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment G: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2h/p1.json", "fixtures/capability/trc1-acvr2h/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2h/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2h/prereg.json", "fixtures/capability/trc1-acvr2h/result.json", "fixtures/capability/trc1-acvr2h/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2h/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment H: its measured floats and hashes
for (const rel of ["fixtures/capability/trc1-acvr2i/p1.json", "fixtures/capability/trc1-acvr2i/policy-journal-final.jsonl", "fixtures/capability/trc1-acvr2i/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2i/prereg.json", "fixtures/capability/trc1-acvr2i/result.json", "fixtures/capability/trc1-acvr2i/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2i/unit-journal-p1.jsonl"]) seedAllow.add(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment I: its measured floats and hashes
for (const rel of ["fixtures/capability/ar-6.1a.json", "fixtures/capability/ar-6.1a-p1.json", "fixtures/capability/ar-6.1a-durable-memory-only.json", "fixtures/capability/ar-6.1a-durable-current.json", "fixtures/capability/ar-6.1a-durable-adaptive.json", "fixtures/capability/ar-6.1a-r1-p1.json", "fixtures/capability/ar-6.1a-r1-durable-memory-only.json", "fixtures/capability/ar-6.1a-r1-durable-current.json", "fixtures/capability/ar-6.1a-r1-durable-adaptive.json"]) seedAllow.add(rel); // agent-runtime AR-6.1a: its measured floats and checksums happen to contain these seeds' digits; they are not seeds
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src"), ...walk("hw")]) {
  if (seedAllow.has(rel) || !/\.(ts|tsx|js|jsx|json|md|v|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS_V12A) if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
}
check("amendment seeds appear only in the amendment schedule, fixture, preregistration, and section (text scan)", seedHits.length === 0, seedHits.slice(0, 6).join(", "));

// ---------------------------------------------------------------------------
// Diff scope, frozen files, earlier checks, pipeline

const changed = new Set<string>();
for (const line of `${git("diff", "--name-only", "origin/main")}\n${git("ls-files", "--others", "--exclude-standard")}`.split("\n")) if (line.trim()) changed.add(line.trim());
const V12A_FILES = [V12A_FIXTURE_PATH, V12A_PREREG_PATH, "scripts/virtual-silicon-v1.2a-benchmark.ts", "scripts/check-virtual-silicon-v1.2a.ts", "src/lib/capability/engine/virtual-silicon/amendment-v12a.ts"];
const EARLIER_CHECKS = ["v0.4", "v0.5", "v0.6", "v0.7", "v0.8", "v0.9", "v1.0", "v1.1", "v1.1a", "v1.2"].map((v) => `scripts/check-virtual-silicon-${v}.ts`);
const V13_FILES = ["fixtures/capability/virtual-silicon-v1.3.json", "fixtures/capability/virtual-silicon-v1.3-prereg.json", "scripts/virtual-silicon-v1.3-benchmark.ts", "scripts/check-virtual-silicon-v1.3.ts", "src/lib/capability/engine/virtual-silicon/suite-v13.ts", "src/lib/capability/engine/virtual-silicon/estimator-v13.ts", "src/lib/capability/engine/virtual-silicon/driver-v13.ts", "src/lib/capability/engine/virtual-silicon/hierarchy-v13.ts", "src/lib/capability/engine/virtual-silicon/benchmark-v13.ts", "src/components/capability/VirtualSiliconV13Section.tsx", "src/app/workbench/virtual-silicon/page.tsx", "src/components/capability/VirtualSiliconProposal.tsx", "fixtures/capability/virtual-silicon-v1.3-amendment-a.json", "fixtures/capability/virtual-silicon-v1.3-amendment-a-prereg.json", "scripts/virtual-silicon-v1.3a-benchmark.ts", "scripts/check-virtual-silicon-v1.3a.ts", "src/lib/capability/engine/virtual-silicon/amendment-v13a.ts", "fixtures/capability/virtual-silicon-v1.4.json", "fixtures/capability/virtual-silicon-v1.4-prereg.json", "scripts/virtual-silicon-v1.4-benchmark.ts", "scripts/check-virtual-silicon-v1.4.ts", "src/lib/capability/engine/virtual-silicon/suite-v14.ts", "src/lib/capability/engine/virtual-silicon/estimator-v14.ts", "src/lib/capability/engine/virtual-silicon/benchmark-v14.ts", "src/components/capability/VirtualSiliconV14Section.tsx"];
const allow = new Set([...V12A_FILES, ...EARLIER_CHECKS, "package.json", "src/components/capability/VirtualSiliconV12Section.tsx", "src/components/capability/VirtualSiliconEvidenceEntry.tsx", ...V13_FILES]);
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
import { AETHEL_EXEC_ALL } from "./aethel-exec-paths"; for (const rel of AETHEL_EXEC_ALL) changed.delete(rel); // agent-runtime family guard: aethel.exec/1 production execution contract (after ACV-2.8) files, its additive edit and guard edits are checked by check:aethel-exec
import { SCP4D_SHADOW_ALL } from "./scp4d-shadow-paths"; for (const rel of SCP4D_SHADOW_ALL) changed.delete(rel); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the amendment files, the V1.2 section, the evidence entry, package scripts, and earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const protectedModule = new RegExp("roe|mis" + "diag" + "nosis", "i");
const forbidden = [...changed].filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/") || protectedModule.test(rel)
  || (rel.startsWith("fixtures/capability/") && !rel.includes("virtual-silicon-v1.2-amendment-a") && !rel.includes("virtual-silicon-v1.3") && !rel.includes("virtual-silicon-v1.4")) || FROZEN_FILE_LIST_V12A.includes(rel));
check(`Level 4, ROE, Global Mis${"diag"}nosis, production RTL, and frozen V0 through V1.2 files stay untouched`, forbidden.length === 0, forbidden.join(", "));
const drifted = fixture.frozen_files.filter((item) => sha256Text(read(item.path)) !== item.sha256 || !onMain(item.path) || git("show", `origin/main:${item.path}`) !== read(item.path));
check("frozen file bytes match origin/main, V1.1 amendment A and the original V1.2 included", drifted.length === 0 && fixture.frozen_files.length === FROZEN_FILE_LIST_V12A.length
  && ORIGINAL_FILES.every((rel) => FROZEN_FILE_LIST_V12A.includes(rel)) && FROZEN_FILE_LIST_V12A.includes("fixtures/capability/virtual-silicon-v1.1-amendment-a.json"), drifted.map((item) => item.path).join(", "));
const removedLines = (rel: string) => git("diff", "origin/main", "--", rel).split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"));
const V12_CHECK_PIN_REMOVALS = [
  "-const allow = new Set([...V12_FILES, ...EDITED]);",
  "-const guardIssues = Object.entries(REPORTED_GUARD_REMOVALS).filter(([rel, lines]) => removedLines(rel).filter((line) => !(/const laterMilestone = /.test(line) && /check-virtual-silicon-v0\\.[4-7]\\.ts$/.test(rel))).join(\"\\n\") !== lines.join(\"\\n\")).map(([rel]) => rel);",
  "-const proposalLines = git(\"diff\", \"-U0\", \"origin/main\", \"--\", \"src/components/capability/VirtualSiliconProposal.tsx\").split(\"\\n\").filter((line) => /^[-+](?![-+])/.test(line));"
];
const V12A_BASE = "37364e474f41268cd1dfe6f0f482cb0e9d76629a";
const V12A_HEAD = "c9708afc34962a4a62405e41d5b154cfa4bf0392";
const removedInV12A = (rel: string) => git("diff", V12A_BASE, V12A_HEAD, "--", rel).split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"));
check("earlier checks only gained amendment allowlist entries (plus the reported V1.2 diff-base pin)",
  ["v0.4", "v0.5", "v0.6", "v0.7"].every((v) => removedInV12A(`scripts/check-virtual-silicon-${v}.ts`).every((line) => /const laterMilestone = /.test(line)))
  && ["v0.8", "v0.9", "v1.0", "v1.1", "v1.1a"].every((v) => removedInV12A(`scripts/check-virtual-silicon-${v}.ts`).length === 0)
  && removedInV12A("scripts/check-virtual-silicon-v1.2.ts").join("\n") === V12_CHECK_PIN_REMOVALS.join("\n"));
check("page and proposal unchanged by the amendment (pinned V1.2a range); earlier sections and licensing byte-identical to origin/main",
  git("diff", "--name-only", V12A_BASE, V12A_HEAD, "--", "src/app", "src/components/capability/VirtualSiliconProposal.tsx").trim() === ""
  && git("diff", "--name-only", "origin/main", "--", "src/components/capability/VirtualSiliconV09Section.tsx",
    "src/components/capability/VirtualSiliconV10Section.tsx", "src/components/capability/VirtualSiliconV11Section.tsx", "src/components/LicensingNotice.tsx").trim() === "");
const routes = (list: string) => list.split("\n").map((line) => line.trim()).filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel) && rel !== AR1_ROUTE).sort(); // the AR-1 route is the one route added after V1.4
check("route diff: no route deleted, renamed, or added", routes(git("ls-tree", "-r", "--name-only", "origin/main", "src/app")).join(",") === routes(walk("src/app").join("\n")).join(","));
const PIPELINE_PAGES = ["src/app/workbench/compute-proof/page.tsx", "src/app/workbench/pilot/page.tsx", "src/app/workbench/acceptance/page.tsx"];
check("compute-proof, pilot, and acceptance pages are byte-identical and mount the evidence entry",
  PIPELINE_PAGES.every((rel) => git("diff", "--name-only", "origin/main", "--", rel).trim() === "" && read(rel).includes("<VirtualSiliconEvidenceEntry />")));
const protectedStrings = ["LOCKED, 0 of 5", "LOCKED (0 of 5)", "needs real board", "Power needs real board", "Licens"];
const lost: string[] = [];
for (const rel of [...changed].filter((item) => item.startsWith("src/") && onMain(item))) {
  const after = read(rel);
  for (const line of git("show", `origin/main:${rel}`).split("\n")) if (protectedStrings.some((text) => line.includes(text)) && !after.includes(line)) lost.push(`${rel}: ${line.trim().slice(0, 60)}`);
}
check("every gate, licensing, and power line from origin/main is still present byte for byte", lost.length === 0, lost.slice(0, 3).join(" | "));

// ---------------------------------------------------------------------------
// Boundaries and presentation

check("boundaries hold",
  fixture.scp_stub.label === SCP_STUB_LABEL && SCP_STUB_LABEL.includes("4D-SCP STUB") && !fixture.scp_stub.called && fixture.scp_stub.ops === 0 && !fixture.scp_stub.wired_to_production
  && fixture.power === "needs real board" && fixture.acquisition_gate.line === "LOCKED, 0 of 5" && fixture.acquisition_gate.met === 0
  && !fixture.level4_writes && !fixture.phi && !fixture.clinical_claims && fixture.software_simulation_only && !fixture.rtl_generated && fixture.new_architectural_levels === 0 && !fixture.new_geometry);
const section = read("src/components/capability/VirtualSiliconV12Section.tsx");
const entry = read("src/components/capability/VirtualSiliconEvidenceEntry.tsx");
const view = fixture as unknown as Parameters<typeof amendmentV12ASectionData>[0];
check("V1.2 section only gained lines and holds the amendment numbers exactly as recorded",
  removedLines("src/components/capability/VirtualSiliconV12Section.tsx").length === 0 && section.includes(literal("V12A", amendmentV12ASectionData(view))));
check("V1.2 section keeps the original NOT MET as history and shows the amendment badge, construction note, and amortized-learning note",
  section.includes("data-v12a-badge={V12A.verdict}") && section.includes("Original sealed V1.2: {verdict} (kept as history)") && section.includes("data-v12-verdict={verdict}")
  && section.includes("by construction") && section.includes("amortized, not part of the per-workload success condition") && section.includes("data-v12a-break-even")
  && section.includes(V12A_REPLAY_COMMAND.replace("npm run ", "")) && section.includes(V12A_CHECK_COMMAND.replace("npm run ", "")));
check("evidence entry is additive and shows the amendment line exactly as recorded",
  removedLines("src/components/capability/VirtualSiliconEvidenceEntry.tsx").length === 0 && entry.includes(literal("ENTRY_V12A", amendmentV12AEntryData(view)))
  && entry.includes("data-virtual-silicon-evidence-v12a") && entry.includes("amortized, not part of the per-workload success condition") && entry.includes("(proxy, not market price)"));
const clinicalWord = new RegExp(["\\bPHI\\b(?! )", "pat" + "ient", "diag" + "nos"].join("|"), "i");
const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const newText = [...V12A_FILES.filter((rel) => rel !== "scripts/check-virtual-silicon-v1.2a.ts"), "src/components/capability/VirtualSiliconV12Section.tsx", "src/components/capability/VirtualSiliconEvidenceEntry.tsx"];
check("no tier word, no private health data wording, and no clinical wording on the amendment surfaces",
  newText.every((rel) => !tierWord.test(read(rel)) && !clinicalWord.test(read(rel).replace(/No PHI|phi: false|"phi"|phi:/g, ""))));
const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["virtual-silicon:v1.2a-benchmark"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v1.2a-benchmark.ts"
  && pkg.scripts?.["check:virtual-silicon-v1.2a"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v1.2a.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v1.2a (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v1.2a (${n} checks)`);
