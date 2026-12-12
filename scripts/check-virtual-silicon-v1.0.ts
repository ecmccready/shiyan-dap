/**
 * TEST ONLY. Virtual Silicon V1.0 persistent recursive verified memory.
 * Also proves the original customer pipeline was only added to, never altered.
 * Run: npm run check:virtual-silicon-v1.0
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
import { reservedSeeds, FRESH_SEEDS as BARRIER_FRESH_SEEDS } from "../src/lib/capability/engine/barrier-node-suite";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { FRESH_SEEDS as SUPERLINEAR_FRESH_SEEDS } from "../src/lib/capability/engine/superlinear-leverage";
import { FRESH_SEEDS as ADAPTIVE_V2_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v2";
import { FRESH_SEEDS as ADAPTIVE_V4_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v4-suite";
import { FRESH_SEEDS as REGIME_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/regime-suite";
import { buildCustomerSavings, mapV10 } from "../src/lib/capability/customer-savings";
import {
  FROZEN_FILE_LIST,
  V10_CHECK_COMMAND,
  V10_FIXTURE_PATH,
  V10_PREREG_PATH,
  V10_REPLAY_COMMAND,
  buildVirtualSiliconV10Fixture,
  v09ParityAgainstFixture,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v10";
import {
  GATE_OPS,
  GENERATION,
  HANDLE_OPS_PER_CHILD,
  L1_ADMISSION_OPS,
  L1_BODY_LOAD_OPS,
  L1_CAPACITY,
  L1_LOAD_INDEX_OPS,
  L1_LOOKUP_OPS,
  L1_PERSIST_OPS,
  L1_WRITE_OPS,
  L2_ADMISSION_OPS,
  L2_CAPACITY,
  L2_LOAD_INDEX_OPS,
  L2_LOOKUP_OPS,
  L2_PERSIST_OPS,
  L2_WRITE_OPS,
  STALE_GENERATION,
  TOMBSTONE_OPS,
  TOUCH_OPS,
} from "../src/lib/capability/engine/virtual-silicon/persistent-memory-v10";
import { CLOSED_FACE_OPS, CLOSED_VERTEX_OPS } from "../src/lib/capability/engine/virtual-silicon/closed-form-v10";
import { SCP_STUB_LABEL } from "../src/lib/capability/engine/virtual-silicon/skip-recovery";
import { FRESH_SEEDS as V0_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite";
import { FRESH_SEEDS as V01_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v01";
import { FRESH_SEEDS as V02_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v02";
import { FRESH_SEEDS as V03_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v03";
import { FRESH_SEEDS as V04_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v04";
import { FRESH_SEEDS as V05_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v05";
import { FRESH_SEEDS as V06_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v06";
import { FRESH_SEEDS as V07_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v07";
import { FRESH_SEEDS as V08_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v08";
import { FRESH_SEEDS as V09_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v09";
import { EPOCHS_PER_RUN, FRESH_SEEDS, RUNS, TASKS_PER_EPOCH, WORKLOADS, buildVirtualSiliconV10Tasks } from "../src/lib/capability/engine/virtual-silicon/suite-v10";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const mainFiles = new Set(execFileSync("git", ["ls-tree", "-r", "--name-only", "origin/main"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\n").filter(Boolean));
const onMain = (rel: string) => mainFiles.has(rel);

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

type ProbeCase = { id: string; expect: string; result: string; passed: boolean; reasons: string[]; scale?: string };
type Arm = {
  id: string;
  tasks: number;
  totalOps: number;
  verifiedOutcomes: number;
  opsPerVerifiedOutcome: number | null;
  bitExact: boolean;
  allVerified: boolean;
  v0ProbesRejected: boolean;
  channelsSumToTotal: boolean;
  controlProbePassed: boolean;
  memoryProbesRejected: number;
  memoryProbesAdversarial: number;
  memoryProbeCases: ProbeCase[];
  levels: Array<{ level: number; totalOps: number }>;
  proxy: { numerator: number; estimatedCostPerVerifiedOutcome: number | null; label: string };
  runs: Array<{ run: number }>;
  reuse: (Record<string, unknown> & { liveRejections: number }) | null;
};
type Test = { test: string; passed: boolean; finite: boolean };
type Versus = { ops: Test; proxy: Test };
type RunRow = { run: number; opsPerVerifiedOutcome: number | null; proxyCostPerVerifiedOutcome: number | null; childHits: number; compositeHits: number };
type PerWorkload = {
  id: string;
  arms: Record<string, { ops: number | null; proxy: number | null }>;
  runs: Array<{ arm: string; runs: RunRow[] }>;
  reuse: { crossRunHits: number; verifiedHits: number };
};
type Secondary = {
  v10_vs_flat: Versus;
  v10_vs_flat_closed_form: Versus;
  fairness_finding: { flat_could_use_same_formulas: boolean; v10_beats_flat_closed_form_proxy: boolean };
  per_workload: PerWorkload[];
};
type Prereg = {
  preregistrationHash: string;
  fresh_seeds: number[];
  fairness_rule: string;
  arms: Array<{ id: string }>;
  memory: { ledger: Record<string, number>; soundness_proof: string; generation_rule: string; persistence_rule: string };
};
type Fixture = Record<string, unknown> & {
  milestone: string;
  verdict: string;
  preregistrationHash: string;
  preregistration_file_sha256: string;
  fixture_sha256: string;
  fresh_seeds: number[];
  new_architectural_levels: number;
  primary: Record<string, boolean | string>;
  aggregate: Record<string, Arm>;
  secondary: Secondary;
  commercialization: Record<string, unknown> & { label: string; customer_benefit: string };
  workloads: Array<{ id: string; kind: string; tasks: number; runs: number; arms: Arm[] }>;
  roadmap: Array<{ code: string; name: string; mark: string }>;
  repeatability: { runs: number; match: boolean };
  v09_parity: { matches: boolean; detail: string };
  frozen_files: Array<{ path: string; sha256: string }>;
  scp_stub: { label: string; called: boolean; ops: number; wired_to_production: boolean };
  power: string;
  acquisition_gate: { line: string; met: number; of: number };
  level4_writes: boolean;
  phi: boolean;
  clinical_claims: boolean;
  software_simulation_only: boolean;
  rtl_generated: boolean;
};

// ---------------------------------------------------------------------------
// Rebuild and hashes

const built = buildVirtualSiliconV10Fixture(v09ParityAgainstFixture());
const fixture = JSON.parse(built.text) as Fixture;
const prereg = JSON.parse(built.preregText) as Prereg;
check("rebuilt fixture equals the committed fixture", read(V10_FIXTURE_PATH) === built.text);
check("rebuilt preregistration equals the committed preregistration", read(V10_PREREG_PATH) === built.preregText);
const preregBody: Record<string, unknown> = { ...prereg };
delete preregBody.preregistrationHash;
check("preregistration hash recomputes", sha256Text(stableJson(preregBody)) === prereg.preregistrationHash && prereg.preregistrationHash === fixture.preregistrationHash);
const fixtureBody: Record<string, unknown> = { ...fixture };
delete fixtureBody.fixture_sha256;
check("fixture body hash recomputes", sha256Text(stableJson(fixtureBody)) === fixture.fixture_sha256);
check("preregistration file hash is recorded", sha256Text(built.preregText) === fixture.preregistration_file_sha256);
check("preregistration holds no result fields",
  !/"(totalOps|verdict|opsPerVerifiedOutcome|verifiedOutcomes|estimatedCostPerVerifiedOutcome|numerator)"/.test(built.preregText));
check("measurement repeats bit-exact", fixture.repeatability.match === true && fixture.repeatability.runs >= 2);

// ---------------------------------------------------------------------------
// Primary and gates

const agg = fixture.aggregate;
const flat = agg["flat"]!;
const fair = agg["flat-closed-form"]!;
const v09 = agg["hierarchical-v0.9"]!;
const v10 = agg["hierarchical-v1.0"]!;
const crossOps = (a: Arm, b: Arm) => `${a.totalOps * b.verifiedOutcomes} < ${b.totalOps * a.verifiedOutcomes}`;
const crossProxy = (a: Arm, b: Arm) => `${a.proxy.numerator * b.verifiedOutcomes} < ${b.proxy.numerator * a.verifiedOutcomes}`;
const beatsOps = (a: Arm, b: Arm) => a.verifiedOutcomes > 0 && b.verifiedOutcomes > 0 && a.totalOps * b.verifiedOutcomes < b.totalOps * a.verifiedOutcomes;
const beatsProxy = (a: Arm, b: Arm) => a.verifiedOutcomes > 0 && b.verifiedOutcomes > 0 && a.proxy.numerator * b.verifiedOutcomes < b.proxy.numerator * a.verifiedOutcomes;
const allArms = Object.values(agg);
const memoryArmIds = ["hierarchical-v0.9", "hierarchical-v1.0", "cheap-verify-only", "persistence-only", "no-recursion"];
check("seven pre-declared arms are present", Object.keys(agg).sort().join(",") === ["cheap-verify-only", "flat", "flat-closed-form", "hierarchical-v0.9", "hierarchical-v1.0", "no-recursion", "persistence-only"].join(","));
const bitExact = allArms.every((arm) => arm.bitExact && arm.allVerified && arm.verifiedOutcomes === arm.tasks);
const probes = allArms.every((arm) => arm.v0ProbesRejected && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.controlProbePassed)
  && memoryArmIds.every((id) => agg[id]!.memoryProbesAdversarial > 0)
  && fixture.workloads.every((w) => w.arms.every((arm) => arm.memoryProbeCases.every((item) => item.passed && item.result === item.expect)));
const accounted = allArms.every((arm) => arm.channelsSumToTotal && arm.levels.reduce((sum, level) => sum + level.totalOps, 0) === arm.totalOps);
const gated = memoryArmIds.every((id) => agg[id]!.reuse !== null && agg[id]!.reuse!.liveRejections === 0);
const met = beatsOps(v10, v09) && beatsProxy(v10, v09) && bitExact && probes && accounted && gated && fixture.v09_parity.matches && fixture.repeatability.match;
check("primary integer tests recompute",
  fixture.primary.ops_test === crossOps(v10, v09) && fixture.primary.proxy_test === crossProxy(v10, v09)
  && fixture.primary.ops_passed === beatsOps(v10, v09) && fixture.primary.proxy_passed === beatsProxy(v10, v09));
check("verdict recomputes from the integer tests and the gates", fixture.verdict === (met ? "MET" : "NOT MET"), fixture.verdict);
check("every arm is bit-exact and every outcome verified", bitExact);
check("every V0 probe and every adversarial memory probe rejected, every valid control accepted", probes);
check("every cost is counted: channels and levels sum to the total", accounted);
check("reuse is gated in every memory arm", gated);
check("V0.9 arm reproduces the recorded V0.9 fixture on the V0.9 schedule", fixture.v09_parity.matches === true && fixture.v09_parity.detail.includes("330037") && fixture.v09_parity.detail.includes("498459"));
check("proxy numerator is totalOps + 2 x memory ops on every arm",
  allArms.every((arm) => arm.proxy.label === "proxy, not market price" && arm.proxy.numerator >= arm.totalOps
    && arm.proxy.estimatedCostPerVerifiedOutcome === arm.proxy.numerator / arm.verifiedOutcomes));
check("V1.0 vs flat and vs flat + closed forms recompute",
  fixture.secondary.v10_vs_flat.ops.test === crossOps(v10, flat) && fixture.secondary.v10_vs_flat.proxy.test === crossProxy(v10, flat)
  && fixture.secondary.v10_vs_flat.proxy.passed === beatsProxy(v10, flat)
  && fixture.secondary.v10_vs_flat_closed_form.ops.test === crossOps(v10, fair) && fixture.secondary.v10_vs_flat_closed_form.proxy.test === crossProxy(v10, fair)
  && fixture.secondary.fairness_finding.flat_could_use_same_formulas === true
  && fixture.secondary.fairness_finding.v10_beats_flat_closed_form_proxy === beatsProxy(v10, fair));

// ---------------------------------------------------------------------------
// Memory probes and ledger

const v10Wanted: Record<string, string> = {
  "poisoned-output": "witness",
  "poisoned-consistent": "witness",
  "poisoned-faces": "faces",
  "stale-generation": "load:stale",
  "wrong-generation": "load:generation",
  "mismatched-condition": "load:condition",
  "mismatched-identity": "witness",
  "mutate-admitted": "frozen",
  "poisoned-composite": "witness",
  "stale-handle-composite": "load:handle",
  "wrong-generation-composite": "load:generation",
};
const v09Wanted: Record<string, string> = { "poisoned-output": "witness", "poisoned-consistent": "witness", "stale-generation": "stale", "mismatched-condition": "condition", "mismatched-identity": "identity" };
const v10ArmIds = ["hierarchical-v1.0", "cheap-verify-only", "persistence-only", "no-recursion"];
check("V1.0 memory probes cover stale, poisoned, and wrong-generation records and reject for the right reason",
  fixture.workloads.every((w) => v10ArmIds.every((id) => {
    const cases = w.arms.find((arm) => arm.id === id)!.memoryProbeCases;
    const ids = cases.map((item) => item.id);
    return Object.keys(v10Wanted).every((key) => ids.includes(key)) && ids.includes("valid-control") && ids.includes("valid-composite-control")
      && cases.every((item) => item.id.startsWith("valid-") ? item.result === "accepted" : item.result === "rejected" && item.reasons.includes(v10Wanted[item.id] ?? "?"));
  })));
check("V0.9 arm runs its own V0.9 probe set",
  fixture.workloads.every((w) => w.arms.find((arm) => arm.id === "hierarchical-v0.9")!.memoryProbeCases.every((item) =>
    item.id === "valid-control" ? item.result === "accepted" : item.result === "rejected" && item.reasons.includes(v09Wanted[item.id] ?? "?"))));
check("persistent ledger constants are the sealed ones",
  L1_CAPACITY === 32 && L2_CAPACITY === 32 && GENERATION === 2 && STALE_GENERATION === 1
  && L1_LOOKUP_OPS === 17 && GATE_OPS === 6 && TOUCH_OPS === 1 && L1_WRITE_OPS === 183 && L1_PERSIST_OPS === 102 && TOMBSTONE_OPS === 1
  && L1_LOAD_INDEX_OPS === 7 && L1_BODY_LOAD_OPS === 79 && L1_ADMISSION_OPS === 448 && HANDLE_OPS_PER_CHILD === 2
  && L2_LOOKUP_OPS === 5 && L2_WRITE_OPS === 22 && L2_PERSIST_OPS === 22 && L2_LOAD_INDEX_OPS === 10 && L2_ADMISSION_OPS === 75
  && CLOSED_VERTEX_OPS === 20 && CLOSED_FACE_OPS === 24
  && prereg.memory.ledger.l1_write === L1_WRITE_OPS && prereg.memory.ledger.l1_admission === L1_ADMISSION_OPS && prereg.memory.ledger.l2_admission === L2_ADMISSION_OPS);
check("soundness proof, generation rule, persistence rule, and fairness rule are in the preregistration",
  typeof prereg.memory.soundness_proof === "string" && prereg.memory.soundness_proof.includes("(D)") && prereg.memory.soundness_proof.includes("(A)")
  && typeof prereg.memory.generation_rule === "string" && typeof prereg.memory.persistence_rule === "string"
  && typeof prereg.fairness_rule === "string" && prereg.arms.some((arm) => arm.id === "flat-closed-form"));

// ---------------------------------------------------------------------------
// Schedule and seeds

const schedule = buildVirtualSiliconV10Tasks();
check("schedule: four workloads x three runs x epochs x tasks, per-run records present",
  WORKLOADS.length === 4 && RUNS === 3
  && ["repeat-cycle", "hot-cold", "no-repeat", "cross-run"].every((id) => fixture.workloads.some((w) => w.id === id))
  && fixture.workloads.every((w) => w.tasks === RUNS * EPOCHS_PER_RUN * TASKS_PER_EPOCH && schedule[w.id as keyof typeof schedule].length === w.tasks
    && w.arms.every((arm) => arm.runs.length === RUNS)));
check("cross-run workload benefits in later runs only through the gates",
  (() => {
    const w = fixture.secondary.per_workload.find((item) => item.id === "cross-run");
    const runs = w?.runs.find((item) => item.arm === "hierarchical-v1.0")?.runs;
    if (!w || !runs) return false;
    return runs[0]!.childHits === 0 && runs[1]!.childHits > 0 && w.reuse.crossRunHits === w.reuse.verifiedHits;
  })());

const priorSeeds = new Set<number>([
  ...reservedSeeds(), ...BARRIER_FRESH_SEEDS, ...SUPERLINEAR_FRESH_SEEDS, ...ADAPTIVE_V2_FRESH_SEEDS, ...ADAPTIVE_V4_FRESH_SEEDS,
  ...REGIME_FRESH_SEEDS, ...V0_FRESH_SEEDS, ...V01_FRESH_SEEDS, ...V02_FRESH_SEEDS, ...V03_FRESH_SEEDS, ...V04_FRESH_SEEDS,
  ...V05_FRESH_SEEDS, ...V06_FRESH_SEEDS, ...V07_FRESH_SEEDS, ...V08_FRESH_SEEDS, ...V09_FRESH_SEEDS, 9, 13,
]);
function collectSeeds(value: unknown, key: string, into: Set<number>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectSeeds(item, key, into);
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) collectSeeds(child, /seed/i.test(childKey) ? childKey : key, into);
    return;
  }
  if (key && /seed/i.test(key) && Number.isInteger(value)) into.add(value as number);
}
for (const name of readdirSync(join(root, "fixtures/capability"))) {
  if (!name.endsWith(".json") || name.startsWith("virtual-silicon-v1.0")) continue;
  collectSeeds(JSON.parse(read(`fixtures/capability/${name}`)), "", priorSeeds);
}
check("fresh seeds are disjoint from 9, 13, reserved seeds, every prior schedule including V0.9, and every fixture seed field",
  FRESH_SEEDS.length === 35 && new Set(FRESH_SEEDS).size === FRESH_SEEDS.length
  && priorSeeds.has(9) && priorSeeds.has(13) && [...V09_FRESH_SEEDS].every((seed) => priorSeeds.has(seed)) && V09_FRESH_SEEDS.length === 11
  && FRESH_SEEDS.every((seed) => !priorSeeds.has(seed))
  && fixture.fresh_seeds.join(",") === [...FRESH_SEEDS].join(",") && prereg.fresh_seeds.join(",") === [...FRESH_SEEDS].join(","));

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
const seedAllow = new Set([
  "src/lib/capability/engine/virtual-silicon/suite-v10.ts",
  "src/components/capability/VirtualSiliconV10Section.tsx",
  V10_FIXTURE_PATH,
  V10_PREREG_PATH,
  "src/lib/capability/engine/virtual-silicon/benchmark-v11.ts",
  "fixtures/capability/virtual-silicon-v1.1-prereg.json",
]);
const seedHits: string[] = [];
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src"), ...walk("hw")]) {
  if (seedAllow.has(rel) || !/\.(ts|tsx|js|jsx|json|md|v|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
}
check("fresh seeds have no prior occurrence outside the V1.0 schedule (text scan)", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

// ---------------------------------------------------------------------------
// Diff scope and frozen files

const changed = new Set<string>();
for (const line of `${git("diff", "--name-only", "origin/main")}\n${git("ls-files", "--others", "--exclude-standard")}`.split("\n")) {
  const rel = line.trim();
  if (rel) changed.add(rel);
}
const PIPELINE_PAGES = ["src/app/workbench/compute-proof/page.tsx", "src/app/workbench/pilot/page.tsx", "src/app/workbench/acceptance/page.tsx"];
const allow = new Set([
  "package.json",
  "src/app/workbench/virtual-silicon/page.tsx",
  ...PIPELINE_PAGES,
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/components/capability/VirtualSiliconV10Section.tsx",
  "src/components/capability/VirtualSiliconEvidenceEntry.tsx",
  "src/components/capability/CustomerSavingsSection.tsx",
  "src/lib/capability/customer-savings.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v10.ts",
  "src/lib/capability/engine/virtual-silicon/persistent-memory-v10.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v10.ts",
  "src/lib/capability/engine/virtual-silicon/closed-form-v10.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v10.ts",
  "scripts/virtual-silicon-v1.0-benchmark.ts",
  "scripts/check-virtual-silicon-v1.0.ts",
  "scripts/check-virtual-silicon-v0.4.ts",
  "scripts/check-virtual-silicon-v0.5.ts",
  "scripts/check-virtual-silicon-v0.6.ts",
  "scripts/check-virtual-silicon-v0.7.ts",
  "scripts/check-virtual-silicon-v0.8.ts",
  "scripts/check-virtual-silicon-v0.9.ts",
  V10_FIXTURE_PATH,
  V10_PREREG_PATH,
  "fixtures/capability/virtual-silicon-v1.1.json",
  "fixtures/capability/virtual-silicon-v1.1-prereg.json",
  "scripts/virtual-silicon-v1.1-benchmark.ts",
  "scripts/check-virtual-silicon-v1.1.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v11.ts",
  "src/lib/capability/engine/virtual-silicon/driver-v11.ts",
  "src/lib/capability/engine/virtual-silicon/experience-v11.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v11.ts",
  "src/components/capability/VirtualSiliconV11Section.tsx",
  "fixtures/capability/virtual-silicon-v1.1-amendment-a.json",
  "fixtures/capability/virtual-silicon-v1.1-amendment-a-prereg.json",
  "scripts/virtual-silicon-v1.1a-benchmark.ts",
  "scripts/check-virtual-silicon-v1.1a.ts",
  "src/lib/capability/engine/virtual-silicon/amendment-v11a.ts",
  "fixtures/capability/virtual-silicon-v1.2.json",
  "fixtures/capability/virtual-silicon-v1.2-prereg.json",
  "scripts/virtual-silicon-v1.2-benchmark.ts",
  "scripts/check-virtual-silicon-v1.2.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v12.ts",
  "src/lib/capability/engine/virtual-silicon/estimator-v12.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v12.ts",
  "src/components/capability/VirtualSiliconV12Section.tsx",
  "fixtures/capability/virtual-silicon-v1.2-amendment-a.json",
  "fixtures/capability/virtual-silicon-v1.2-amendment-a-prereg.json",
  "scripts/virtual-silicon-v1.2a-benchmark.ts",
  "scripts/check-virtual-silicon-v1.2a.ts",
  "src/lib/capability/engine/virtual-silicon/amendment-v12a.ts",
  "fixtures/capability/virtual-silicon-v1.3.json",
  "fixtures/capability/virtual-silicon-v1.3-prereg.json",
  "scripts/virtual-silicon-v1.3-benchmark.ts",
  "scripts/check-virtual-silicon-v1.3.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v13.ts",
  "src/lib/capability/engine/virtual-silicon/estimator-v13.ts",
  "src/lib/capability/engine/virtual-silicon/driver-v13.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v13.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v13.ts",
  "src/components/capability/VirtualSiliconV13Section.tsx",
  "fixtures/capability/virtual-silicon-v1.3-amendment-a.json",
  "fixtures/capability/virtual-silicon-v1.3-amendment-a-prereg.json",
  "scripts/virtual-silicon-v1.3a-benchmark.ts",
  "scripts/check-virtual-silicon-v1.3a.ts",
  "src/lib/capability/engine/virtual-silicon/amendment-v13a.ts",
  "fixtures/capability/virtual-silicon-v1.4.json",
  "fixtures/capability/virtual-silicon-v1.4-prereg.json",
  "scripts/virtual-silicon-v1.4-benchmark.ts",
  "scripts/check-virtual-silicon-v1.4.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v14.ts",
  "src/lib/capability/engine/virtual-silicon/estimator-v14.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v14.ts",
  "src/components/capability/VirtualSiliconV14Section.tsx",
]);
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
check("the diff stays inside the V1.0 files, the pipeline evidence entries, and the earlier allowlists", unexpected.length === 0, unexpected.join(", "));
const forbidden = [...changed].filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/") || /roe|misdiagnosis/i.test(rel)
  || (rel.startsWith("fixtures/capability/") && !rel.includes("virtual-silicon-v1.0") && !rel.includes("virtual-silicon-v1.1") && !rel.includes("virtual-silicon-v1.2") && !rel.includes("virtual-silicon-v1.3") && !rel.includes("virtual-silicon-v1.4")) || FROZEN_FILE_LIST.includes(rel));
check("Level 4, ROE, Global Misdiagnosis, production RTL, V0 through V0.9 fixtures and engines stay untouched", forbidden.length === 0, forbidden.join(", "));
const drifted = fixture.frozen_files.filter((item) => {
  if (sha256Text(read(item.path)) !== item.sha256) return true;
  try {
    execFileSync("git", ["diff", "--quiet", "origin/main", "--", item.path], { cwd: root, stdio: "ignore" });
    return false;
  } catch {
    return true;
  }
});
check("frozen fixture and engine bytes match origin/main, V0.9 included",
  drifted.length === 0 && fixture.frozen_files.length === FROZEN_FILE_LIST.length
  && ["fixtures/capability/virtual-silicon-v0.9.json", "src/lib/capability/engine/virtual-silicon/benchmark-v09.ts", "src/lib/capability/engine/virtual-silicon/hierarchy-v09.ts", "src/lib/capability/engine/virtual-silicon/self-memory-v09.ts"].every((path) => FROZEN_FILE_LIST.includes(path)),
  drifted.map((item) => item.path).join(", "));
const removedLines = (rel: string) => git("diff", "origin/main", "--", rel).split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"));
const guardEdit = /proposal\.includes\('\{ code: "V(0\.9|1\.0|1\.1|1\.2|1\.3|1\.4|1\.5)", name: "(Adaptive multiscale execution|Recursive verified memory|Hardware correspondence)", mark: "(CURRENT|PROPOSED|RECORDED)" \}'\)/;
check("prior check edits only add allowlist entries (plus the reported V0.9 roadmap guard edit)",
  ["v0.4", "v0.5", "v0.6", "v0.7", "v0.8"].every((v) => removedLines(`scripts/check-virtual-silicon-${v}.ts`).every((line) => /const laterMilestone = /.test(line)))
  && removedLines("scripts/check-virtual-silicon-v0.9.ts").every((line) => guardEdit.test(line))
  && removedLines("scripts/check-virtual-silicon-v0.9.ts").length <= 2);
check("the V0.9 section and every earlier section are unchanged",
  git("diff", "--name-only", "origin/main", "--", "src/components/capability/VirtualSiliconV09Section.tsx").trim() === "");
check("proposal edit only flips the V0.9 and V1.0 roadmap marks",
  (() => {
    const lines = git("diff", "-U0", "origin/main", "--", "src/components/capability/VirtualSiliconProposal.tsx").split("\n").filter((line) => /^[-+](?![-+])/.test(line));
    const current = read("src/components/capability/VirtualSiliconProposal.tsx");
    return current.includes('{ code: "V0.9", name: "Adaptive multiscale execution", mark: "RECORDED" }')
      && /\{ code: "V1\.0", name: "Recursive verified memory", mark: "(CURRENT|RECORDED)" \}/.test(current)
      && lines.every((line) => /^[-+] {2}\{ code: "V\d\.\d", name: "[^"]+", mark: "(RECORDED|CURRENT|PROPOSED)" \},$/.test(line));
  })());

// ---------------------------------------------------------------------------
// Original pipeline: routes unchanged, pages only gained additive evidence

const routes = (list: string) => list.split("\n").map((line) => line.trim()).filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel)).sort();
const mainRoutes = routes(git("ls-tree", "-r", "--name-only", "origin/main", "src/app"));
const nowRoutes = routes(walk("src/app").join("\n"));
if (nowRoutes.includes(AR1_ROUTE)) nowRoutes.splice(nowRoutes.indexOf(AR1_ROUTE), 1); // the AR-1 route is the one route added after V1.4
const deletedRoutes = mainRoutes.filter((rel) => !nowRoutes.includes(rel));
const renames = git("diff", "--name-status", "-M", "origin/main", "--", "src/app").split("\n").filter((line) => /^(R|D)/.test(line));
check("no existing src/app/**/page.tsx route was deleted or renamed", deletedRoutes.length === 0 && renames.length === 0 && mainRoutes.length > 0, [...deletedRoutes, ...renames].join(", "));
check("no new route was added", nowRoutes.length === mainRoutes.length);
const changedPages = [...changed].filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel));
const pageRemovals = changedPages.filter((rel) => removedLines(rel).length > 0);
check("every changed page only gained lines (no line removed or rewritten)", pageRemovals.length === 0, pageRemovals.join(", "));
const pipelineAdds = (rel: string) => git("diff", "origin/main", "--", rel).split("\n").filter((line) => line.startsWith("+") && !line.startsWith("+++")).map((line) => line.slice(1).trim());
check("pipeline pages gained only the evidence-entry import and mount",
  PIPELINE_PAGES.every((rel) => {
    const importLine = 'import { VirtualSiliconEvidenceEntry } from "@/components/capability/VirtualSiliconEvidenceEntry";';
    const page = read(rel);
    return page.includes(importLine) && page.includes("<VirtualSiliconEvidenceEntry />")
      && pipelineAdds(rel).every((line) => line === importLine || line === "<VirtualSiliconEvidenceEntry />");
  }));
const unchangedSurfaces = ["src/components/LicensingNotice.tsx", "src/app/workbench/acquisition/page.tsx", "src/app/workbench/offer/page.tsx", "src/app/workbench/journey/page.tsx", "src/components/ProofToPilot.tsx", "src/lib/commercial/proof-to-pilot.ts"];
check("licensing notice, acquisition, offer, journey, and proof-to-pilot surfaces are byte-identical to origin/main",
  unchangedSurfaces.every((rel) => git("diff", "--name-only", "origin/main", "--", rel).trim() === ""));
const protectedStrings = ["LOCKED, 0 of 5", "LOCKED (0 of 5)", "needs real board", "Power needs real board", "Licens"];
const lostStrings: string[] = [];
for (const rel of [...changed].filter((item) => item.startsWith("src/") && onMain(item))) {
  const before = git("show", `origin/main:${rel}`).split("\n");
  const after = read(rel);
  for (const line of before) if (protectedStrings.some((text) => line.includes(text)) && !after.includes(line)) lostStrings.push(`${rel}: ${line.trim().slice(0, 80)}`);
}
check("every gate, licensing, and power line from origin/main is still present byte for byte", lostStrings.length === 0, lostStrings.slice(0, 4).join(" | "));

// ---------------------------------------------------------------------------
// Customer savings

let savingsThrew = false;
let savings: ReturnType<typeof buildCustomerSavings> | null = null;
try {
  savings = buildCustomerSavings();
} catch {
  savingsThrew = true;
}
const measured = savings?.measuredV10.find((item) => item.milestone === "V1.0");
const money = fixture.commercialization;
check("customer savings never throws and maps V1.0 through the frozen field map",
  !savingsThrew && measured !== undefined && measured.label === "proxy, not market price" && measured.verdict === fixture.verdict
  && measured.proxyCostPerVerifiedOutcome.v10 === v10.proxy.estimatedCostPerVerifiedOutcome
  && measured.proxyCostPerVerifiedOutcome.flat === flat.proxy.estimatedCostPerVerifiedOutcome
  && savings!.measured.some((item) => item.milestone === "V0.9"));
check("a saving is listed only for a baseline whose proxy is strictly higher",
  measured !== undefined
  && measured.savingBaselines.every((id) => (id === "flat" ? beatsProxy(v10, flat) : id === "flat-closed-form" ? beatsProxy(v10, fair) : beatsProxy(v10, v09)))
  && measured.noSavingBaselines.every((id) => !(id === "flat" ? beatsProxy(v10, flat) : id === "flat-closed-form" ? beatsProxy(v10, fair) : beatsProxy(v10, v09)))
  && (beatsProxy(v10, flat) || money.customer_benefit.includes("No saving is stated against: flat")));
check("customer savings field map returns null on malformed or overclaiming input instead of throwing",
  (() => {
    try {
      const overclaim = JSON.parse(built.text) as Record<string, unknown> & { commercialization: Record<string, unknown> };
      overclaim.commercialization.saving_baselines = ["flat", "flat-closed-form", "hierarchical-v0.9"];
      overclaim.commercialization.no_saving_baselines = [];
      const shouldBeNull = beatsProxy(v10, flat) && beatsProxy(v10, fair) ? null : mapV10(overclaim, V10_FIXTURE_PATH);
      return mapV10(null as unknown as Record<string, unknown>, V10_FIXTURE_PATH) === null
        && mapV10({}, V10_FIXTURE_PATH) === null
        && mapV10({ milestone: "V1.0", commercialization: { label: "x" } }, V10_FIXTURE_PATH) === null
        && shouldBeNull === null;
    } catch {
      return false;
    }
  })());
check("proxy framing is labeled and claims no revenue",
  money.label === "proxy, not market price" && money.customer_benefit.includes("Proxy, not market price") && money.customer_benefit.includes("No revenue")
  && !/revenue of|\$\d/.test(money.customer_benefit));

// ---------------------------------------------------------------------------
// Boundaries, roadmap, page

check("boundaries hold",
  fixture.scp_stub.label === SCP_STUB_LABEL && SCP_STUB_LABEL.includes("4D-SCP STUB") && fixture.scp_stub.called === false && fixture.scp_stub.ops === 0 && fixture.scp_stub.wired_to_production === false
  && fixture.power === "needs real board" && fixture.acquisition_gate.line === "LOCKED, 0 of 5" && fixture.acquisition_gate.met === 0
  && fixture.level4_writes === false && fixture.phi === false && fixture.clinical_claims === false && fixture.software_simulation_only === true
  && fixture.rtl_generated === false && fixture.new_architectural_levels === 0);
check("roadmap: V0.9 RECORDED, V1.0 CURRENT, V1.1 PROPOSED",
  fixture.roadmap.map((item) => `${item.code}:${item.mark}`).join(",") === "V0.9:RECORDED,V1.0:CURRENT,V1.1:PROPOSED");

const section = read("src/components/capability/VirtualSiliconV10Section.tsx");
const entry = read("src/components/capability/VirtualSiliconEvidenceEntry.tsx");
const proposal = read("src/components/capability/VirtualSiliconProposal.tsx");
const page = read("src/app/workbench/virtual-silicon/page.tsx");
const savingsSection = read("src/components/capability/CustomerSavingsSection.tsx");
const s = (v: unknown) => JSON.stringify(String(v));
const shown = [
  `hash: ${s(fixture.preregistrationHash)}`,
  `body: ${s(fixture.fixture_sha256)}`,
  `verdict: ${s(fixture.verdict)}`,
  `opsTest: ${s(fixture.primary.ops_test)}`,
  `proxyTest: ${s(fixture.primary.proxy_test)}`,
  `flatProxyTest: ${s(fixture.secondary.v10_vs_flat.proxy.test)}`,
  `fairProxyTest: ${s(fixture.secondary.v10_vs_flat_closed_form.proxy.test)}`,
  `seeds: ${s(fixture.fresh_seeds.join(", "))}`,
  `statement: ${JSON.stringify(money.customer_benefit)}`,
  ...Object.keys(agg).map((id) => {
    const arm = agg[id]!;
    return `totalOps: ${s(arm.totalOps)}, per: ${s(arm.opsPerVerifiedOutcome)}, proxy: ${s(arm.proxy.estimatedCostPerVerifiedOutcome)}, verified: ${s(`${arm.verifiedOutcomes}/${arm.tasks}`)}, probes: ${s(`${arm.memoryProbesRejected}/${arm.memoryProbesAdversarial}`)}`;
  }),
  ...fixture.secondary.per_workload.flatMap((w) => ["hierarchical-v0.9", "hierarchical-v1.0"].map((id) => `${JSON.stringify(id)}: { ops: ${s(w.arms[id]!.ops)}, proxy: ${s(w.arms[id]!.proxy)} }`)),
  ...fixture.secondary.per_workload.flatMap((w) => w.runs.filter((r) => r.arm === "hierarchical-v1.0").flatMap((r) => r.runs.map((x) =>
    `{ workload: ${s(w.id)}, arm: ${s(r.arm)}, run: ${s(x.run)}, per: ${s(x.opsPerVerifiedOutcome)}, proxy: ${s(x.proxyCostPerVerifiedOutcome)}, childHits: ${s(x.childHits)}, compositeHits: ${s(x.compositeHits)} }`))),
  `fraction: ${s((v10.reuse as Record<string, unknown>).fraction)}`,
  `crossRunHits: ${s((v10.reuse as Record<string, unknown>).crossRunHits)}`,
];
const missing = shown.filter((bit) => !section.includes(bit));
check("workbench shows the V1.0 numbers exactly as recorded", missing.length === 0, missing.slice(0, 4).join(" | "));
check("evidence entry shows the V1.0 numbers exactly as recorded",
  entry.includes(`v09Ops: ${s(v09.opsPerVerifiedOutcome)}`) && entry.includes(`v10Ops: ${s(v10.opsPerVerifiedOutcome)}`) && entry.includes(`flatOps: ${s(flat.opsPerVerifiedOutcome)}`)
  && entry.includes(`v09Proxy: ${s(v09.proxy.estimatedCostPerVerifiedOutcome)}`) && entry.includes(`v10Proxy: ${s(v10.proxy.estimatedCostPerVerifiedOutcome)}`)
  && entry.includes(`flatProxy: ${s(flat.proxy.estimatedCostPerVerifiedOutcome)}`) && entry.includes(`proxyBelowFlat: ${JSON.stringify(beatsProxy(v10, flat))}`)
  && entry.includes("proxy, not market price") && entry.includes("Additional evidence") && entry.includes("Supporting evidence only"));
check("workbench shows the V1.0 comparison, proxy, persistence, recursion, generation results, badge, and boundaries",
  section.includes("V1.0 — Persistent recursive verified memory")
  && section.includes("data-v10-verdict={verdict}") && section.includes("data-v10-badge") && section.includes("CURRENT — SOFTWARE SIMULATION")
  && section.includes("data-v10-arm={arm.id}") && section.includes("data-v10-ablation={arm.id}") && section.includes("data-v10-workload={w.id}")
  && section.includes("data-v10-run=") && section.includes("data-v10-persistence") && section.includes("data-v10-generation") && section.includes("data-v10-probe={probe.id}")
  && section.includes("data-v10-cheap-check") && section.includes("data-v10-fairness") && section.includes("data-v10-proxy")
  && section.includes("proxy, not market price") && section.includes("{SCP_STUB_LABEL}") && section.includes("4D-SCP stays unwired")
  && section.includes("needs real board") && section.includes("LOCKED, 0 of 5") && section.includes("Software simulation only")
  && section.includes('{ code: "V0.9", name: "Adaptive multiscale execution", mark: "RECORDED"')
  && section.includes('{ code: "V1.0", name: "Recursive verified memory", mark: "CURRENT"')
  && section.includes('{ code: "V1.1", name: "Hardware correspondence", mark: "PROPOSED"')
  && section.includes(V10_REPLAY_COMMAND.replace("npm run ", "")) && section.includes(V10_CHECK_COMMAND.replace("npm run ", ""))
  && page.includes("<VirtualSiliconV10Section />") && page.includes('href="#v10-persistent-memory"') && page.includes("<VirtualSiliconV09Section />")
  && page.includes("<VirtualSiliconPipelineNote />")
  && proposal.includes('{ code: "V0.9", name: "Adaptive multiscale execution", mark: "RECORDED" }')
  && proposal.includes('{ code: "V1.0", name: "Recursive verified memory", mark: "RECORDED" }')
  && proposal.includes('{ code: "V1.5", name: "Hardware correspondence", mark: "PROPOSED" }')
  && savingsSection.includes("MeasuredBlockV10") && savingsSection.includes("data-measured-saving-baselines"));
const linkHrefs = [...section.matchAll(/\{ href: "([^"]+)", label: "[^"]+" \}/g)].map((m) => m[1]!);
const routeOf = (href: string) => (href === "/" ? "src/app/page.tsx" : `src/app${href}/page.tsx`);
check("virtual-silicon links back to existing offer, pilot, journey, acquisition, and acceptance routes, and shows the constraint",
  linkHrefs.length >= 8 && linkHrefs.every((href) => nowRoutes.includes(routeOf(href)))
  && ["/workbench/offer", "/workbench/pilot", "/workbench/journey", "/workbench/acquisition", "/workbench/acceptance", "/workbench/compute-proof", "/workspace"].every((href) => linkHrefs.includes(href))
  && section.includes("Virtual Silicon is supporting evidence for the primary customer journey") && section.includes("data-pipeline-note"),
  linkHrefs.filter((href) => !nowRoutes.includes(routeOf(href))).join(", "));
check("evidence entry is mounted on the existing proof and acceptance surfaces",
  PIPELINE_PAGES.every((rel) => read(rel).includes("<VirtualSiliconEvidenceEntry />")) && entry.includes('href="/workbench/virtual-silicon#v10-persistent-memory"'));

const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const surfaces = [...allow].filter((rel) => rel.includes("v10") || rel.includes("v1.0") || rel.includes("V10") || rel.includes("EvidenceEntry") || rel.includes("ustomer") || rel.includes("page.tsx"));
const tierHits: string[] = [];
for (const rel of surfaces) {
  const before = onMain(rel) ? git("show", `origin/main:${rel}`) : "";
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line) && !before.includes(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from every line V1.0 added", tierHits.length === 0, tierHits.join(", "));
const clinicalHits = surfaces.filter((rel) => (rel.includes("v10") || rel.includes("V10") || rel.includes("v1.0") || rel.includes("EvidenceEntry")) && rel !== "scripts/check-virtual-silicon-v1.0.ts")
  .filter((rel) => /\bPHI\b(?! )|patient|diagnos/i.test(read(rel).replace(/No PHI|phi: false|"phi"|phi:/g, "")));
check("no PHI or clinical wording on the V1.0 surfaces", clinicalHits.length === 0, clinicalHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.[V10_REPLAY_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v1.0-benchmark.ts"
  && pkg.scripts?.[V10_CHECK_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v1.0.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v1.0 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v1.0 (${n} checks)`);
