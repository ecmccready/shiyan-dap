/**
 * TEST ONLY. Virtual Silicon V0.7 Level 1 interface.
 * Run: npm run check:virtual-silicon-v0.7
 */
import { AR1_PATHS } from "./agent-runtime-paths"; // Agent Runtime milestone (AR-1), after V1.4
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
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { reservedSeeds, FRESH_SEEDS as BARRIER_FRESH_SEEDS } from "../src/lib/capability/engine/barrier-node-suite";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { FRESH_SEEDS as SUPERLINEAR_FRESH_SEEDS } from "../src/lib/capability/engine/superlinear-leverage";
import { FRESH_SEEDS as ADAPTIVE_V2_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v2";
import { FRESH_SEEDS as ADAPTIVE_V4_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v4-suite";
import { FRESH_SEEDS as REGIME_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/regime-suite";
import { buildCustomerSavings } from "../src/lib/capability/customer-savings";
import {
  V07_CHECK_COMMAND,
  V07_FIXTURE_PATH,
  V07_PREREG_PATH,
  V07_REPLAY_COMMAND,
  buildVirtualSiliconV07Fixture,
  preregistrationBody,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v07";
import { SCP_STUB_LABEL } from "../src/lib/capability/engine/virtual-silicon/skip-recovery";
import { FRESH_SEEDS as V0_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite";
import { FRESH_SEEDS as V01_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v01";
import { FRESH_SEEDS as V02_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v02";
import { FRESH_SEEDS as V03_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v03";
import { FRESH_SEEDS as V04_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v04";
import { FRESH_SEEDS as V05_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v05";
import { FRESH_SEEDS as V06_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v06";
import { FRESH_SEEDS, buildVirtualSiliconV07Tasks } from "../src/lib/capability/engine/virtual-silicon/suite-v07";

const BODY_SHA256 = "513c8170dfa419e82ca578e054b46f384adefe614f7d876f9a4398364b260d17";
const FILE_SHA256 = "28da749b6019b93913cc43f2cdb4ae3f10cce900b9b76dd38c8522aa43b4ee7e";
const PREREGISTRATION_SHA256 = "45d9f5190a21ac90593ab72d610a3a7165a42a7eef4e6e2a3275c4818f511bf3";
const PREREGISTRATION_FILE_SHA256 = "d7daba23832935c06068a22c1ae2eb7421510ccacf9c3c1661709c036a451fa3";
const DECLARED_FLAT = 1176;
const DECLARED_HIERARCHICAL = 1362;

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const built = buildVirtualSiliconV07Fixture();
const again = buildVirtualSiliconV07Fixture();
const fixtureText = read(V07_FIXTURE_PATH);
const preregText = read(V07_PREREG_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash && built.preregHash === again.preregHash);
check("committed fixture and preregistration match the replay", fixtureText === built.text && preregText === built.preregText);
check("body, file, and preregistration hashes are the committed values",
  built.hash === BODY_SHA256
  && sha(fixtureText) === FILE_SHA256
  && built.fileSha256 === FILE_SHA256
  && built.preregHash === PREREGISTRATION_SHA256
  && sha(preregText) === PREREGISTRATION_FILE_SHA256
  && sha256Text(preregText) === PREREGISTRATION_FILE_SHA256);

const preregBody = JSON.parse(preregText) as Record<string, unknown>;
delete preregBody.preregistrationHash;
const prereg = JSON.parse(preregText) as {
  preregistrationHash: string;
  results_forbidden_in_this_file: boolean;
  fresh_seeds: number[];
  barrier_node: boolean;
  skip_and_recovery: boolean;
  edge_nodes: boolean;
  bound_numerator: number;
  bound_denominator: number;
  declared_flat_ops_per_task: number;
  declared_hierarchical_ops_per_task: number;
  levels_built: number[];
  levels_not_built: number[];
  milestone_v1_status: string;
  tasks: Array<{ outcome?: number; seed: number }>;
  scope: { level2: boolean; level3: boolean; new_memory_systems: boolean; edge_nodes: number };
};
check("preregistration hash was sealed before measured results",
  sha256Text(stableJson(preregBody)) === PREREGISTRATION_SHA256
  && prereg.preregistrationHash === PREREGISTRATION_SHA256
  && stableJson(preregBody) === stableJson(preregistrationBody(buildVirtualSiliconV07Tasks()))
  && prereg.results_forbidden_in_this_file === true
  && prereg.barrier_node === false
  && prereg.skip_and_recovery === false
  && prereg.edge_nodes === false
  && prereg.bound_numerator === 227
  && prereg.bound_denominator === 196
  && prereg.declared_flat_ops_per_task === DECLARED_FLAT
  && prereg.declared_hierarchical_ops_per_task === DECLARED_HIERARCHICAL
  && prereg.levels_built.join(",") === "0,1"
  && prereg.levels_not_built.join(",") === "2,3"
  && prereg.milestone_v1_status === "PROPOSED"
  && !("totalOps" in prereg)
  && !("verdict" in prereg)
  && prereg.tasks.every((task) => task.outcome === undefined)
  && prereg.scope.level2 === false
  && prereg.scope.level3 === false
  && prereg.scope.new_memory_systems === false
  && prereg.scope.edge_nodes === 0);

type Arm = {
  id: string;
  totalOps: number;
  opsPerVerifiedOutcome: number;
  verifiedOutcomes: number;
  verifiedRatio: string;
  bitExactMatches: number;
  bitExactRatio: string;
  faceMismatches: number;
  probesRejected: number;
  probeRatio: string;
  totalCells: number;
  vertexOps: number;
  faceOps: number;
  outcomeOps: number;
  localCommunicationOps: number;
  routeOps: number;
  directedMessages: number;
  featureCrossingOps: number;
  featureCrossings: number;
  publishOps: number;
  publishCrossings: number;
  parentReadOps: number;
  parentReads: number;
  aggregationOps: number;
  aggregations: number;
  probeOps: number;
  verifyOps: number;
  scpStubOps: number;
  edgeNodeOps: number;
  barrierLoopOps: number;
  interLevelMessages: number;
  interLevelOps: number;
  channelsSumToTotal: boolean;
};
type Workload = {
  id: string;
  tasks: number;
  seeds: number[];
  bound_test: string;
  bound_passed: boolean;
  correct: boolean;
  accounted: boolean;
  finite: boolean;
  passed: boolean;
  arms: Arm[];
};
const fixture = JSON.parse(fixtureText) as {
  verdict: string;
  power: string;
  preregistrationHash: string;
  fixture_sha256: string;
  physical_chip_claim: boolean;
  rtl_generated: boolean;
  fresh_seeds: number[];
  milestone_v1: string;
  small_scale_level1_test: boolean;
  levels_built: number[];
  levels_not_built: number[];
  acquisition_gate: { line: string; met: number; of: number };
  scp_stub: { label: string; is_rtl_hardware: boolean; called: boolean; ops: number };
  scope: { level2: boolean; level3: boolean; new_memory_systems: boolean; all_to_all: boolean; shared_bus: boolean; edge_nodes: number };
  configuration: { barrier_node: boolean; skip_and_recovery: boolean; edge_nodes: boolean };
  bound: { numerator: number; denominator: number; declared_flat_ops_per_task: number; declared_hierarchical_ops_per_task: number };
  question: { id: string; verdict: string; prompt: string; failing_workloads: string[]; aggregate_passed: boolean };
  workloads: Workload[];
  aggregate: {
    tasks: number;
    ratio: number;
    bound_test: string;
    bound_passed: boolean;
    correct: boolean;
    accounted: boolean;
    flat: { totalOps: number; opsPerVerifiedOutcome: number; interLevelMessages: number; interLevelOps: number; verifiedOutcomes: number };
    hierarchical: { totalOps: number; opsPerVerifiedOutcome: number; interLevelMessages: number; interLevelOps: number; verifiedOutcomes: number };
  };
  replay: { command: string; check: string };
};

const component = read("src/components/capability/VirtualSiliconProposal.tsx");
const page = read("src/app/workbench/virtual-silicon/page.tsx");
check("recorded boundary stays a software simulation",
  fixture.preregistrationHash === PREREGISTRATION_SHA256
  && fixture.fixture_sha256 === BODY_SHA256
  && fixture.power === "needs real board"
  && fixture.physical_chip_claim === false
  && fixture.rtl_generated === false
  && fixture.acquisition_gate.line === "LOCKED, 0 of 5"
  && fixture.acquisition_gate.met === 0
  && fixture.acquisition_gate.of === 5
  && fixture.scp_stub.label === SCP_STUB_LABEL
  && fixture.scp_stub.is_rtl_hardware === false
  && fixture.scp_stub.called === false
  && fixture.scp_stub.ops === 0
  && fixture.configuration.barrier_node === false
  && fixture.configuration.skip_and_recovery === false
  && fixture.configuration.edge_nodes === false
  && fixture.scope.level2 === false
  && fixture.scope.level3 === false
  && fixture.scope.new_memory_systems === false
  && fixture.scope.all_to_all === false
  && fixture.scope.shared_bus === false
  && fixture.scope.edge_nodes === 0
  && fixture.small_scale_level1_test === true
  && fixture.milestone_v1 === "PROPOSED"
  && fixture.levels_built.join(",") === "0,1"
  && fixture.levels_not_built.join(",") === "2,3"
  && fixture.replay.command === V07_REPLAY_COMMAND
  && fixture.replay.check === V07_CHECK_COMMAND
  && fixture.fresh_seeds.join(",") === [...FRESH_SEEDS].join(",")
  && fixture.bound.numerator === 227
  && fixture.bound.denominator === 196
  && fixture.bound.declared_flat_ops_per_task === DECLARED_FLAT
  && fixture.bound.declared_hierarchical_ops_per_task === DECLARED_HIERARCHICAL);

function within(flatOps: number, hierarchicalOps: number): { passed: boolean; test: string } {
  const left = hierarchicalOps * DECLARED_FLAT;
  const right = flatOps * DECLARED_HIERARCHICAL;
  return { passed: flatOps > 0 && hierarchicalOps > 0 && left <= right, test: `${left} <= ${right}` };
}

let accounting = true;
let correctness = true;
let questionsOk = true;
for (const workload of fixture.workloads) {
  if (workload.tasks !== 8 || workload.seeds.length !== 2) questionsOk = false;
  const flat = workload.arms.find((arm) => arm.id === "flat");
  const hierarchical = workload.arms.find((arm) => arm.id === "hierarchical");
  if (!flat || !hierarchical) {
    questionsOk = false;
    continue;
  }
  for (const item of [flat, hierarchical]) {
    const interOps = item.featureCrossingOps + item.publishOps + item.parentReadOps + item.routeOps + item.aggregationOps;
    const interMessages = item.featureCrossings + item.publishCrossings + item.parentReads + item.directedMessages + item.aggregations;
    const parts = item.vertexOps + item.faceOps + item.outcomeOps + item.localCommunicationOps + interOps + item.probeOps + item.verifyOps + item.scpStubOps;
    if (parts !== item.totalOps || interOps !== item.interLevelOps || interMessages !== item.interLevelMessages || item.channelsSumToTotal !== true) {
      accounting = false;
    }
    if (item.edgeNodeOps !== 0 || item.barrierLoopOps !== 0 || item.scpStubOps !== 0) accounting = false;
    if (item.verifiedOutcomes !== workload.tasks || item.verifiedRatio !== `${workload.tasks}/${workload.tasks}`) correctness = false;
    if (item.bitExactMatches !== item.totalCells || item.totalCells !== workload.tasks * 4 || item.faceMismatches !== 0) correctness = false;
    if (item.probesRejected !== item.totalCells || item.probeRatio !== `${item.totalCells}/${item.totalCells}`) correctness = false;
    if (item.opsPerVerifiedOutcome !== item.totalOps / item.verifiedOutcomes) correctness = false;
  }
  if (flat.verifyOps !== 0 || hierarchical.verifyOps !== workload.tasks * (4 * 9 + 11)) correctness = false;
  const bound = within(flat.totalOps, hierarchical.totalOps);
  if (workload.bound_test !== bound.test || workload.bound_passed !== bound.passed || workload.passed !== (bound.passed && workload.correct && workload.accounted && workload.finite)) {
    questionsOk = false;
  }
  if (flat.totalOps !== workload.tasks * DECLARED_FLAT || hierarchical.totalOps !== workload.tasks * DECLARED_HIERARCHICAL) questionsOk = false;
}
const flatSum = fixture.workloads.reduce((sum, workload) => sum + (workload.arms.find((arm) => arm.id === "flat")?.totalOps ?? 0), 0);
const hierarchicalSum = fixture.workloads.reduce((sum, workload) => sum + (workload.arms.find((arm) => arm.id === "hierarchical")?.totalOps ?? 0), 0);
const taskSum = fixture.workloads.reduce((sum, workload) => sum + workload.tasks, 0);
const aggregateBound = within(flatSum, hierarchicalSum);
const finite = fixture.workloads.every((workload) => workload.finite) && aggregateBound.passed && fixture.aggregate.correct && fixture.aggregate.accounted;
const passed = finite && fixture.workloads.every((workload) => workload.passed) && fixture.aggregate.correct;
const expectedVerdict = passed ? "MET" : finite ? "NOT MET" : "INSUFFICIENT_EVIDENCE";
if (fixture.aggregate.flat.totalOps !== flatSum || fixture.aggregate.hierarchical.totalOps !== hierarchicalSum) questionsOk = false;
if (fixture.aggregate.tasks !== taskSum || fixture.aggregate.bound_test !== aggregateBound.test || fixture.aggregate.bound_passed !== aggregateBound.passed) questionsOk = false;
if (fixture.question.verdict !== expectedVerdict || fixture.verdict !== expectedVerdict || fixture.question.failing_workloads.length !== 0) questionsOk = false;
if (fixture.aggregate.ratio !== 1.158163265306) questionsOk = false;
check("every arm is bit-exact, fully verified, and rejects every probe", correctness);
check("inter-level messages, probes, and witness compares sit inside totalOps", accounting);
check("the integer bound holds on every workload and in aggregate", questionsOk && expectedVerdict === "MET");

const priorSeeds = new Set<number>([
  ...reservedSeeds(),
  ...V0_FRESH_SEEDS,
  ...V01_FRESH_SEEDS,
  ...V02_FRESH_SEEDS,
  ...V03_FRESH_SEEDS,
  ...V04_FRESH_SEEDS,
  ...V05_FRESH_SEEDS,
  ...V06_FRESH_SEEDS,
  ...BARRIER_FRESH_SEEDS,
  ...ADAPTIVE_V2_FRESH_SEEDS,
  ...ADAPTIVE_V4_FRESH_SEEDS,
  ...REGIME_FRESH_SEEDS,
  ...SUPERLINEAR_FRESH_SEEDS,
  9,
  13,
]);
function collectSeeds(value: unknown, key: string, into: Set<number>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectSeeds(item, key, into);
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) {
      collectSeeds(child, /seed/i.test(childKey) ? childKey : key, into);
    }
    return;
  }
  if (key && /seed/i.test(key) && Number.isInteger(value)) into.add(value as number);
}
const fixtureDir = join(root, "fixtures/capability");
for (const name of readdirSync(fixtureDir)) {
  if (!name.endsWith(".json") || name.startsWith("virtual-silicon-v0.7")) continue;
  collectSeeds(JSON.parse(read(`fixtures/capability/${name}`)), "", priorSeeds);
}
check("fresh seeds are disjoint from reserved seeds, prior schedules, and earlier fixture seed fields",
  FRESH_SEEDS.length === 4
  && new Set(FRESH_SEEDS).size === 4
  && priorSeeds.has(9)
  && priorSeeds.has(13)
  && FRESH_SEEDS.every((seed) => !priorSeeds.has(seed))
  && [...V06_FRESH_SEEDS].every((seed) => priorSeeds.has(seed)));

function walk(rel: string): string[] {
  const abs = join(root, rel);
  if (!existsSync(abs) || !statSync(abs).isDirectory()) return existsSync(abs) ? [rel] : [];
  const out: string[] = [];
  for (const name of readdirSync(abs)) {
    if (name === "node_modules" || name === ".git") continue;
    const child = `${rel}/${name}`;
    if (statSync(join(root, child)).isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}
const seedAllow = new Set([
  "src/lib/capability/engine/virtual-silicon/suite-v07.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  V07_FIXTURE_PATH,
  V07_PREREG_PATH,
]);
const seedHits: string[] = [];
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src"), ...walk("hw")]) {
  if (seedAllow.has(rel)) continue;
  if (!/\.(ts|tsx|js|jsx|json|md|v|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) {
    if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
  }
}
check("fresh seeds have no prior occurrence outside the V0.7 schedule", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

const changed = new Set<string>();
const diff = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" });
const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" });
for (const line of `${diff}\n${untracked}`.split("\n")) {
  const rel = line.trim();
  if (rel) changed.add(rel);
}
const allow = new Set([
  "package.json",
  "src/app/workbench/virtual-silicon/page.tsx",
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/lib/capability/engine/virtual-silicon/tetrahedral-unit-v07.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v07.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v07.ts",
  "scripts/virtual-silicon-v0.7-benchmark.ts",
  "scripts/check-virtual-silicon-v0.7.ts",
  "scripts/check-virtual-silicon-v0.6.ts",
  "scripts/check-virtual-silicon-v0.5.ts",
  "scripts/check-virtual-silicon-v0.4.ts",
  V07_FIXTURE_PATH,
  V07_PREREG_PATH,
]);
const laterMilestone = /(?:^|\/)(?:virtual-silicon-v0\.8(?:-prereg)?\.json|virtual-silicon-v0\.8-benchmark\.ts|check-virtual-silicon-v0\.8\.ts|hierarchy-v08\.ts|cluster-v08\.ts|routing-v08\.ts|accounting-v08\.ts|benchmark-v08\.ts|suite-v08\.ts|virtual-silicon-v0\.9(?:-prereg)?\.json|virtual-silicon-v0\.9-benchmark\.ts|check-virtual-silicon-v0\.9\.ts|suite-v09\.ts|self-memory-v09\.ts|hierarchy-v09\.ts|autonomy-v09\.ts|benchmark-v09\.ts|VirtualSiliconV09Section\.tsx|customer-savings\.ts|CustomerSavingsSection\.tsx|virtual-silicon-v1\.0(?:-prereg)?\.json|virtual-silicon-v1\.0-benchmark\.ts|check-virtual-silicon-v1\.0\.ts|suite-v10\.ts|persistent-memory-v10\.ts|hierarchy-v10\.ts|closed-form-v10\.ts|benchmark-v10\.ts|VirtualSiliconV10Section\.tsx|VirtualSiliconEvidenceEntry\.tsx|workbench\/acceptance\/page\.tsx|workbench\/compute-proof\/page\.tsx|workbench\/pilot\/page\.tsx|workbench\/virtual-silicon\/page\.tsx|VirtualSiliconProposal\.tsx|virtual-silicon-v1\.1(?:-prereg)?\.json|virtual-silicon-v1\.1-benchmark\.ts|check-virtual-silicon-v1\.1\.ts|suite-v11\.ts|driver-v11\.ts|experience-v11\.ts|benchmark-v11\.ts|VirtualSiliconV11Section\.tsx|check-virtual-silicon-v0\.[4-9]\.ts|check-virtual-silicon-v1\.0\.ts|virtual-silicon-v1\.1-amendment-a(?:-prereg)?\.json|virtual-silicon-v1\.1a-benchmark\.ts|check-virtual-silicon-v1\.1a\.ts|amendment-v11a\.ts|check-virtual-silicon-v1\.1\.ts|check-virtual-silicon-v0\.8\.ts|virtual-silicon-v1\.2(?:-prereg)?\.json|virtual-silicon-v1\.2-benchmark\.ts|check-virtual-silicon-v1\.2\.ts|suite-v12\.ts|estimator-v12\.ts|benchmark-v12\.ts|VirtualSiliconV12Section\.tsx|virtual-silicon-v1\.2-amendment-a(?:-prereg)?\.json|virtual-silicon-v1\.2a-benchmark\.ts|check-virtual-silicon-v1\.2a\.ts|amendment-v12a\.ts|virtual-silicon-v1\.3(?:-prereg)?\.json|virtual-silicon-v1\.3-benchmark\.ts|check-virtual-silicon-v1\.3\.ts|suite-v13\.ts|estimator-v13\.ts|driver-v13\.ts|hierarchy-v13\.ts|benchmark-v13\.ts|VirtualSiliconV13Section\.tsx|virtual-silicon-v1\.3-amendment-a(?:-prereg)?\.json|virtual-silicon-v1\.3a-benchmark\.ts|check-virtual-silicon-v1\.3a\.ts|amendment-v13a\.ts|virtual-silicon-v1\.4(?:-prereg)?\.json|virtual-silicon-v1\.4-benchmark\.ts|check-virtual-silicon-v1\.4\.ts|suite-v14\.ts|estimator-v14\.ts|benchmark-v14\.ts|VirtualSiliconV14Section\.tsx)$/;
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
const unexpected = [...changed].filter((rel) => !allow.has(rel) && !laterMilestone.test(rel));
check("the diff stays inside the V0.7 files or the V0.8 milestone", unexpected.length === 0, unexpected.join(", "));
const frozen = [...changed].filter((rel) => (
  rel.startsWith("src/lib/level4/")
  || rel.startsWith("hw/scp4d/rtl/")
  || rel.startsWith("hw/scp4d/")
  || (rel.startsWith("fixtures/capability/virtual-silicon-v0") && !rel.includes("v0.7") && !rel.includes("v0.8") && !rel.includes("v0.9"))
  || rel === "src/lib/capability/engine/virtual-silicon/cell.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/memory.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/skip-recovery.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/cluster-v04.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/edge-nodes-v05.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/edge-nodes-v06.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/benchmark-v06.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/suite-v06.ts"
  || rel === "src/lib/capability/engine/barrier-node.ts"
));
check("Level 4, production RTL, and V0 through V0.6 stay untouched", frozen.length === 0, frozen.join(", "));

const savings = buildCustomerSavings();
const unmapped = savings.unmapped.find((item) => item.milestone === "V0.7");
check("customer savings shows V0.7 as unmapped and adds no savings row",
  savings.rows.every((row) => row.milestone !== "V0.7")
  && unmapped?.verdict === "INSUFFICIENT_EVIDENCE"
  && unmapped.reason.includes("no frozen field map"));

let displayOk = true;
const required = [
  'flatOps: "18816"',
  'hierarchicalOps: "21792"',
  'flatPer: "1176"',
  'hierarchicalPer: "1362"',
  'flatMessages: "1088"',
  'hierarchicalMessages: "1872"',
  'flatMessageOps: "2560"',
  'hierarchicalMessageOps: "4784"',
  'bound: "227/196"',
  'ratio: "1.158163265306"',
  'test: "25627392 <= 25627392"',
  'verdict: "MET"',
  'feature: "512"',
  'featureOps: "1024"',
  'publish: "816"',
  'publishOps: "1632"',
  'parent: "176"',
  'parentOps: "352"',
  'aggregations: "176"',
  'aggregationOps: "1008"',
];
for (const bit of required) {
  if (!component.includes(bit)) displayOk = false;
}
check("workbench shows the V0.7 comparison, hierarchy, and replay command",
  displayOk
  && component.includes("V0.7 — Level 1 interface")
  && component.includes("V0 cell")
  && component.includes("V1 cluster")
  && component.includes("V2 supercluster")
  && component.includes("V3 virtual chip")
  && component.includes("data-composition={item.scale}")
  && component.includes("data-v07-verdict={verdict}")
  && component.includes("data-v07-arm={`${workload.id}-${arm}`}")
  && component.includes("4D-SCP STUB")
  && component.includes("not the RTL 4D-SCP hardware")
  && component.includes("npm run virtual-silicon:v0.7-benchmark")
  && component.includes("LOCKED, 0 of 5")
  && component.includes("needs real board")
  && component.includes(PREREGISTRATION_SHA256)
  && component.includes(BODY_SHA256)
  && component.includes([...FRESH_SEEDS].join(", "))
  && page.includes('href="#v07-composition"')
  && page.includes('href="#composition-hierarchy"')
  && page.includes('href="#v06-adaptive-edge"')
  && page.includes("PROPOSED / NOT YET IMPLEMENTED")
  && page.includes("IMPLEMENTED — SOFTWARE SIMULATION")
  && page.includes("Milestone V1 stays proposed")
  && ["V1", "V2", "V3", "V4"].every((id) => {
    const start = component.indexOf(`id: "${id}"`);
    const next = id === "V4" ? component.indexOf("const CONFIGURATIONS", start) : component.indexOf(`id: "V${Number(id.slice(1)) + 1}"`, start + 4);
    const block = start >= 0 && next > start ? component.slice(start, next) : "";
    return block.includes('status: "PROPOSED"') && !block.includes("IMPLEMENTED");
  }));

const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const surfaces = [
  "src/lib/capability/engine/virtual-silicon/tetrahedral-unit-v07.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v07.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v07.ts",
  "scripts/virtual-silicon-v0.7-benchmark.ts",
  "scripts/check-virtual-silicon-v0.7.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/app/workbench/virtual-silicon/page.tsx",
  V07_FIXTURE_PATH,
  V07_PREREG_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the V0.7 surfaces", tierHits.length === 0, tierHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.[V07_REPLAY_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v0.7-benchmark.ts"
  && pkg.scripts?.[V07_CHECK_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v0.7.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v0.7 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v0.7 (${n} checks)`);
