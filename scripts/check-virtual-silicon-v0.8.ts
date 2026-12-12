/**
 * TEST ONLY. Virtual Silicon V0.8 Level 2 supercluster.
 * Run: npm run check:virtual-silicon-v0.8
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
  BOUND_DENOMINATOR,
  BOUND_NUMERATOR,
  PRIOR_LEVEL_DENOMINATOR,
  PRIOR_LEVEL_NUMERATOR,
  V08_CHECK_COMMAND,
  V08_FIXTURE_PATH,
  V08_PREREG_PATH,
  V08_REPLAY_COMMAND,
  buildVirtualSiliconV08Fixture,
  preregistrationBody,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v08";
import { SCP_STUB_LABEL } from "../src/lib/capability/engine/virtual-silicon/skip-recovery";
import { FRESH_SEEDS as V0_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite";
import { FRESH_SEEDS as V01_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v01";
import { FRESH_SEEDS as V02_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v02";
import { FRESH_SEEDS as V03_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v03";
import { FRESH_SEEDS as V04_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v04";
import { FRESH_SEEDS as V05_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v05";
import { FRESH_SEEDS as V06_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v06";
import { FRESH_SEEDS as V07_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v07";
import { FRESH_SEEDS, buildVirtualSiliconV08Tasks } from "../src/lib/capability/engine/virtual-silicon/suite-v08";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const built = buildVirtualSiliconV08Fixture();
const fixture = JSON.parse(built.text) as {
  milestone: string;
  verdict: string;
  preregistrationHash: string;
  preregistration_file_sha256: string;
  fixture_sha256: string;
  fresh_seeds: number[];
  level3: string;
  probes_rejected: boolean;
  level3_fold_refused: boolean;
  bound: { numerator: number; denominator: number; prior_level_numerator: number; prior_level_denominator: number };
  acceptance: Array<{ id: number; name: string; passed: boolean }>;
  repeatability: { runs: number; match: boolean; hash: string };
  frozen_files: Array<{ path: string; sha256: string }>;
  bonds: Array<{ bond: string; child_a_edge: number; child_b_edge: number; unused_child_edges: number[] }>;
  interface: { children: number; cells: number; ports: number; edges: number };
  scp_stub: { label: string; called: boolean; ops: number };
  aggregate: {
    tasks: number;
    cells: number;
    ratio: number;
    bound_test: string;
    bound_passed: boolean;
    correct: boolean;
    accounted: boolean;
    speedup_claimed: boolean;
    flat: { totalOps: number; opsPerVerifiedOutcome: number; verifiedOutcomes: number; interLevelMessages: number; interLevelOps: number };
    hierarchical: { totalOps: number; opsPerVerifiedOutcome: number; verifiedOutcomes: number; interLevelMessages: number; interLevelOps: number };
  };
  messages: { flat: Array<{ level: number; type: string; count: number; ops: number }>; hierarchical: Array<{ level: number; type: string; count: number; ops: number }> };
  workloads: Array<{
    id: string;
    tasks: number;
    passed: boolean;
    correct: boolean;
    bound_passed: boolean;
    levels: Array<{ level: number; flatOps: number; hierarchicalOps: number }>;
    arms: Array<{ id: string; totalOps: number; verifiedOutcomes: number; bitExactMatches: number; totalCells: number; probesRejected: number; channelsSumToTotal: boolean; declaredRoutes: number }>;
  }>;
  question: { verdict: string; failing_workloads: string[] };
};
const prereg = JSON.parse(built.preregText) as { preregistrationHash: string; bound_numerator: number; bound_denominator: number; results_forbidden_in_this_file: boolean };
const diskFixture = read(V08_FIXTURE_PATH);
const diskPrereg = read(V08_PREREG_PATH);
const v07 = JSON.parse(read("fixtures/capability/virtual-silicon-v0.7.json")) as { bound: { numerator: number; denominator: number } };

check("replay matches the stored fixture and preregistration", built.text === diskFixture && built.preregText === diskPrereg);
check("preregistration hash matches the sealed body",
  fixture.preregistrationHash === built.preregHash
  && fixture.preregistrationHash === prereg.preregistrationHash
  && sha256Text(stableJson(preregistrationBody())) === built.preregHash
  && sha256Text(diskPrereg) === fixture.preregistration_file_sha256
  && sha256Text(diskFixture) === built.fileSha256);
check("the preregistration carries no measured result fields",
  prereg.results_forbidden_in_this_file === true
  && !diskPrereg.includes("\"totalOps\"")
  && !diskPrereg.includes("\"verdict\"")
  && !diskPrereg.includes("\"opsPerVerifiedOutcome\""));

check("the bound is the square of the V0.7 measured ratio",
  v07.bound.numerator === 227
  && v07.bound.denominator === 196
  && PRIOR_LEVEL_NUMERATOR === 227
  && PRIOR_LEVEL_DENOMINATOR === 196
  && BOUND_NUMERATOR === 227 * 227
  && BOUND_DENOMINATOR === 196 * 196
  && fixture.bound.numerator === 51529
  && fixture.bound.denominator === 38416
  && prereg.bound_numerator === 51529
  && prereg.bound_denominator === 38416);

function gcd(left: number, right: number): number {
  let a = left;
  let b = right;
  while (b !== 0) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a;
}
const flatOps = fixture.aggregate.flat.totalOps;
const hierarchicalOps = fixture.aggregate.hierarchical.totalOps;
const divisor = gcd(flatOps, hierarchicalOps);
const left = hierarchicalOps * BOUND_DENOMINATOR;
const right = flatOps * BOUND_NUMERATOR;
check("the integer test matches the stored totals and is not the reduced measured ratio",
  fixture.aggregate.bound_test === `${left} <= ${right}`
  && fixture.aggregate.bound_passed === (left <= right)
  && (hierarchicalOps / divisor !== BOUND_NUMERATOR || flatOps / divisor !== BOUND_DENOMINATOR)
  && fixture.aggregate.speedup_claimed === false
  && hierarchicalOps > flatOps);

const levelFlat = fixture.workloads.reduce((sum, workload) => sum + workload.levels.reduce((inner, level) => inner + level.flatOps, 0), 0);
const levelHierarchical = fixture.workloads.reduce((sum, workload) => sum + workload.levels.reduce((inner, level) => inner + level.hierarchicalOps, 0), 0);
const flatMessageOps = fixture.messages.flat.reduce((sum, row) => sum + row.ops, 0);
const hierarchicalMessageOps = fixture.messages.hierarchical.reduce((sum, row) => sum + row.ops, 0);
check("level rows and message rows sum to totalOps",
  levelFlat === flatOps
  && levelHierarchical === hierarchicalOps
  && flatMessageOps === flatOps
  && hierarchicalMessageOps === hierarchicalOps
  && fixture.aggregate.accounted === true);

check("both arms are bit-exact and reject every probe",
  fixture.aggregate.correct === true
  && fixture.probes_rejected === true
  && fixture.aggregate.flat.verifiedOutcomes === fixture.aggregate.tasks
  && fixture.aggregate.hierarchical.verifiedOutcomes === fixture.aggregate.tasks
  && fixture.workloads.every((workload) => workload.correct && workload.passed && workload.bound_passed
    && workload.arms.every((arm) => arm.bitExactMatches === arm.totalCells && arm.probesRejected === arm.totalCells && arm.channelsSumToTotal && arm.verifiedOutcomes === workload.tasks)));

check("hierarchy, routing, repeatability, and Level 3 refusal hold",
  fixture.interface.children === 4
  && fixture.interface.cells === 16
  && fixture.interface.ports === 4
  && fixture.interface.edges === 6
  && fixture.aggregate.cells === fixture.aggregate.tasks * 16
  && fixture.bonds.map((bond) => bond.bond).join(",") === "0-1,0-2,0-3,1-2,1-3,2-3"
  && fixture.bonds.every((bond) => bond.child_a_edge <= 2 && bond.child_b_edge <= 2 && bond.unused_child_edges.join(",") === "3,4,5")
  && fixture.level3 === "PROPOSED"
  && fixture.level3_fold_refused === true
  && fixture.repeatability.runs === 2
  && fixture.repeatability.match === true
  && fixture.acceptance.length === 9
  && fixture.acceptance.every((item) => item.passed)
  && fixture.verdict === "MET"
  && fixture.question.verdict === "MET"
  && fixture.question.failing_workloads.length === 0
  && fixture.milestone === "V0.8");

check("the stub keeps its label and is not called",
  fixture.scp_stub.label === SCP_STUB_LABEL
  && fixture.scp_stub.called === false
  && fixture.scp_stub.ops === 0
  && SCP_STUB_LABEL.includes("4D-SCP STUB"));

const schedule = buildVirtualSiliconV08Tasks();
check("the stored schedule matches the builder",
  fixture.workloads.length === 2
  && fixture.workloads.every((workload) => workload.tasks === schedule[workload.id as "compact" | "spread"].length)
  && fixture.aggregate.tasks === Object.values(schedule).reduce((sum, tasks) => sum + tasks.length, 0));

const priorSeeds = new Set<number>([
  ...reservedSeeds(),
  ...BARRIER_FRESH_SEEDS,
  ...SUPERLINEAR_FRESH_SEEDS,
  ...ADAPTIVE_V2_FRESH_SEEDS,
  ...ADAPTIVE_V4_FRESH_SEEDS,
  ...REGIME_FRESH_SEEDS,
  ...V0_FRESH_SEEDS,
  ...V01_FRESH_SEEDS,
  ...V02_FRESH_SEEDS,
  ...V03_FRESH_SEEDS,
  ...V04_FRESH_SEEDS,
  ...V05_FRESH_SEEDS,
  ...V06_FRESH_SEEDS,
  ...V07_FRESH_SEEDS,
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
for (const name of readdirSync(join(root, "fixtures/capability"))) {
  if (!name.endsWith(".json") || name.startsWith("virtual-silicon-v0.8")) continue;
  collectSeeds(JSON.parse(read(`fixtures/capability/${name}`)), "", priorSeeds);
}
check("fresh seeds are disjoint from reserved seeds, prior schedules, and earlier fixture seed fields",
  FRESH_SEEDS.length === 4
  && new Set(FRESH_SEEDS).size === 4
  && priorSeeds.has(9)
  && priorSeeds.has(13)
  && FRESH_SEEDS.every((seed) => !priorSeeds.has(seed))
  && [...V07_FRESH_SEEDS].every((seed) => priorSeeds.has(seed))
  && fixture.fresh_seeds.join(",") === [...FRESH_SEEDS].join(","));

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
  "src/lib/capability/engine/virtual-silicon/suite-v08.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  V08_FIXTURE_PATH,
  V08_PREREG_PATH,
]);
seedAllow.add("fixtures/capability/ar-6.1.json"); // agent-runtime AR-6.1: its measured floats happen to contain these seeds' digits; they are not seeds
const seedHits: string[] = [];
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src"), ...walk("hw")]) {
  if (seedAllow.has(rel)) continue;
  if (!/\.(ts|tsx|js|jsx|json|md|v|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) {
    if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
  }
}
check("fresh seeds have no prior occurrence outside the V0.8 schedule", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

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
  "src/lib/capability/engine/virtual-silicon/accounting-v08.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v08.ts",
  "src/lib/capability/engine/virtual-silicon/cluster-v08.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v08.ts",
  "src/lib/capability/engine/virtual-silicon/routing-v08.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v08.ts",
  "scripts/virtual-silicon-v0.8-benchmark.ts",
  "scripts/check-virtual-silicon-v0.8.ts",
  "scripts/check-virtual-silicon-v0.4.ts",
  "scripts/check-virtual-silicon-v0.5.ts",
  "scripts/check-virtual-silicon-v0.6.ts",
  "scripts/check-virtual-silicon-v0.7.ts",
  V08_FIXTURE_PATH,
  V08_PREREG_PATH,
  "src/lib/capability/engine/virtual-silicon/suite-v09.ts",
  "src/lib/capability/engine/virtual-silicon/self-memory-v09.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v09.ts",
  "src/lib/capability/engine/virtual-silicon/autonomy-v09.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v09.ts",
  "src/components/capability/VirtualSiliconV09Section.tsx",
  "src/components/capability/CustomerSavingsSection.tsx",
  "src/lib/capability/customer-savings.ts",
  "scripts/virtual-silicon-v0.9-benchmark.ts",
  "scripts/check-virtual-silicon-v0.8.ts",
  "scripts/check-virtual-silicon-v0.9.ts",
  "fixtures/capability/virtual-silicon-v0.9.json",
  "fixtures/capability/virtual-silicon-v0.9-prereg.json",
  "fixtures/capability/virtual-silicon-v1.0.json",
  "fixtures/capability/virtual-silicon-v1.0-prereg.json",
  "scripts/virtual-silicon-v1.0-benchmark.ts",
  "scripts/check-virtual-silicon-v1.0.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v10.ts",
  "src/lib/capability/engine/virtual-silicon/persistent-memory-v10.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v10.ts",
  "src/lib/capability/engine/virtual-silicon/closed-form-v10.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v10.ts",
  "src/components/capability/VirtualSiliconV10Section.tsx",
  "src/components/capability/VirtualSiliconEvidenceEntry.tsx",
  "src/app/workbench/acceptance/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  "src/app/workbench/pilot/page.tsx",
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
check("the diff stays inside the V0.8 files and the earlier allowlists", unexpected.length === 0, unexpected.join(", "));
const frozen = [...changed].filter((rel) => (
  rel.startsWith("src/lib/level4/")
  || rel.startsWith("hw/scp4d/")
  || (rel.startsWith("fixtures/capability/virtual-silicon-v0") && !rel.includes("v0.8") && !rel.includes("v0.9"))
  || rel === "src/lib/capability/engine/virtual-silicon/cell.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/memory.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/skip-recovery.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/cluster-v04.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/tetrahedral-unit-v07.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/benchmark-v07.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/suite-v07.ts"
  || rel === "src/lib/capability/engine/barrier-node.ts"
));
check("Level 4, production RTL, and V0 through V0.7 stay untouched", frozen.length === 0, frozen.join(", "));

const drifted = fixture.frozen_files.filter((item) => {
  if (sha256Text(read(item.path)) !== item.sha256) return true;
  try {
    execFileSync("git", ["diff", "--quiet", "origin/main", "--", item.path], { cwd: root, stdio: "ignore" });
    return false;
  } catch {
    return true;
  }
});
check("frozen fixture and engine bytes match origin/main", drifted.length === 0, drifted.map((item) => item.path).join(", "));

const savings = buildCustomerSavings();
const unmapped = savings.unmapped.find((item) => item.milestone === "V0.8");
check("customer savings shows V0.8 as unmapped and adds no savings row",
  savings.rows.every((row) => row.milestone !== "V0.8")
  && unmapped?.verdict === "INSUFFICIENT_EVIDENCE"
  && unmapped.reason.includes("no frozen field map"));

const component = read("src/components/capability/VirtualSiliconProposal.tsx");
const page = read("src/app/workbench/virtual-silicon/page.tsx");
const shown = [
  `hash: "${fixture.preregistrationHash}"`,
  `body: "${fixture.fixture_sha256}"`,
  `verdict: "${fixture.verdict}"`,
  `bound: "${fixture.bound.numerator}/${fixture.bound.denominator}"`,
  `ratio: "${fixture.aggregate.ratio}"`,
  `test: "${fixture.aggregate.bound_test}"`,
  `flatOps: "${fixture.aggregate.flat.totalOps}"`,
  `hierarchicalOps: "${fixture.aggregate.hierarchical.totalOps}"`,
  `flatPer: "${fixture.aggregate.flat.opsPerVerifiedOutcome}"`,
  `hierarchicalPer: "${fixture.aggregate.hierarchical.opsPerVerifiedOutcome}"`,
  `probes: "${fixture.aggregate.flat.verifiedOutcomes === fixture.aggregate.tasks ? `${fixture.aggregate.cells}/${fixture.aggregate.cells}` : ""}"`,
];
check("workbench shows the V0.8 comparison, acceptance table, sequence, and replay command",
  shown.every((bit) => component.includes(bit))
  && component.includes("V0.8 — Level 2 supercluster")
  && component.includes("data-v08-verdict={verdict}")
  && component.includes("data-v08-acceptance={item.id}")
  && component.includes("data-v08-arm={`${workload.id}-${arm}`}")
  && component.includes("data-v08-level={level.level}")
  && component.includes("data-v08-message={`${arm}-${row.level}-${row.type}`}")
  && component.includes("data-v08-child={child}")
  && component.includes("4D-SCP STUB")
  && component.includes("not the RTL 4D-SCP hardware")
  && component.includes("npm run virtual-silicon:v0.8-benchmark")
  && component.includes("LOCKED, 0 of 5")
  && component.includes("needs real board")
  && component.includes([...FRESH_SEEDS].join(", "))
  && component.includes("V0.9")
  && component.includes("Adaptive multiscale execution")
  && component.includes("V1.0")
  && component.includes("Recursive verified memory")
  && component.includes("V1.1")
  && component.includes("Hardware correspondence")
  && component.includes("earlier proposal")
  && component.includes("superseded")
  && component.includes("Level 3 stays proposed")
  && page.includes('href="#v08-supercluster"')
  && page.includes('href="#v07-composition"')
  && page.includes("Milestone V1 stays proposed")
  && page.includes("PROPOSED / NOT YET IMPLEMENTED")
  && page.includes("IMPLEMENTED — SOFTWARE SIMULATION")
  && ["V1", "V2", "V3", "V4"].every((id) => {
    const start = component.indexOf(`id: "${id}"`);
    const next = id === "V4" ? component.indexOf("const CONFIGURATIONS", start) : component.indexOf(`id: "V${Number(id.slice(1)) + 1}"`, start + 4);
    const block = start >= 0 && next > start ? component.slice(start, next) : "";
    return block.includes('status: "PROPOSED"') && !block.includes("IMPLEMENTED");
  }));

const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const surfaces = [
  "src/lib/capability/engine/virtual-silicon/accounting-v08.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v08.ts",
  "src/lib/capability/engine/virtual-silicon/cluster-v08.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v08.ts",
  "src/lib/capability/engine/virtual-silicon/routing-v08.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v08.ts",
  "scripts/virtual-silicon-v0.8-benchmark.ts",
  "scripts/check-virtual-silicon-v0.8.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/app/workbench/virtual-silicon/page.tsx",
  V08_FIXTURE_PATH,
  V08_PREREG_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the V0.8 surfaces", tierHits.length === 0, tierHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.[V08_REPLAY_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v0.8-benchmark.ts"
  && pkg.scripts?.[V08_CHECK_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v0.8.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v0.8 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v0.8 (${n} checks)`);
