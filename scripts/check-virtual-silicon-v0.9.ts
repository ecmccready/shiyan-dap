/**
 * TEST ONLY. Virtual Silicon V0.9 adaptive multiscale execution.
 * Run: npm run check:virtual-silicon-v0.9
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
import { buildCustomerSavings, mapV09 } from "../src/lib/capability/customer-savings";
import {
  FROZEN_FILE_LIST,
  V09_CHECK_COMMAND,
  V09_FIXTURE_PATH,
  V09_PREREG_PATH,
  V09_REPLAY_COMMAND,
  buildVirtualSiliconV09Fixture,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v09";
import {
  CONDITION_KEY,
  EVICT_OPS,
  LOOKUP_OPS,
  LRU_TOUCH_OPS,
  MEMORY_CAPACITY,
  VERIFY_OPS,
  VIEW_WITNESS_OPS,
  WRITE_OPS,
} from "../src/lib/capability/engine/virtual-silicon/self-memory-v09";
import { DECISION_OPS, EVIDENCE_READ_OPS, REPROBE_AFTER_EPOCHS, THRESHOLD_DENOMINATOR, THRESHOLD_NUMERATOR, WARMUP_EPOCHS } from "../src/lib/capability/engine/virtual-silicon/autonomy-v09";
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
import { EPOCHS, FRESH_SEEDS, TASKS_PER_EPOCH, WORKLOADS, buildVirtualSiliconV09Tasks } from "../src/lib/capability/engine/virtual-silicon/suite-v09";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

type Level = { level: number; totalOps: number; interLevelOps: number };
type Arm = {
  id: string;
  tasks: number;
  totalOps: number;
  opsPerVerifiedOutcome: number | null;
  verifiedOutcomes: number;
  interLevelOps: number;
  interLevelMessages: number;
  bitExactMatches: number;
  cells: number;
  v0ProbesRejected: boolean;
  levels: Level[];
  channelsSumToTotal: boolean;
  memoryProbesRejected: number;
  memoryProbesAdversarial: number;
  memoryProbeCases: Array<{ id: string; expect: string; result: string; passed: boolean; reasons: string[] }>;
  epochs: Array<{ epoch: number; opsPerVerifiedOutcome: number | null; action: string | null; childHits: number }>;
  decisions: Array<{ epoch: number; action: string; lookups: number; verifiedHits: number; nextAction: string }>;
  proxy: { estimatedCostPerVerifiedOutcome: number | null; label: string };
};
type Fixture = {
  milestone: string;
  verdict: string;
  preregistrationHash: string;
  preregistration_file_sha256: string;
  fixture_sha256: string;
  fresh_seeds: number[];
  new_architectural_levels: number;
  primary: Record<string, boolean | string>;
  aggregate: Record<string, Arm & { bitExact: boolean; allVerified: boolean; reuse: { fraction: string; rate: number; liveRejections: number } | null }>;
  secondary: {
    overhead_reduction: Record<string, number | string | boolean>;
    ablation: Array<{ id: string; beats_flat: boolean; beats_v08: boolean }>;
    reuse: { fraction: string; rate: number; liveRejections: number };
    memory_probe_rejections: { rejected: number; adversarial: number };
    per_workload: Array<{ id: string; kind: string }>;
    no_repeat: { id: string; kind: string } | null;
    flat_memory_note: string;
  };
  commercialization: Record<string, unknown> & { label: string; customer_benefit: string };
  workloads: Array<{ id: string; kind: string; tasks: number; arms: Arm[] }>;
  roadmap: Array<{ code: string; name: string; mark: string }>;
  repeatability: { runs: number; match: boolean };
  frozen_files: Array<{ path: string; sha256: string }>;
  scp_stub: { label: string; called: boolean; ops: number };
  power: string;
  acquisition_gate: { line: string; met: number; of: number };
  level4_writes: boolean;
  phi: boolean;
  clinical_claims: boolean;
  software_simulation_only: boolean;
};

const built = buildVirtualSiliconV09Fixture();
const fixture = JSON.parse(built.text) as Fixture;
const prereg = JSON.parse(built.preregText) as Record<string, unknown> & { preregistrationHash: string; fresh_seeds: number[] };

check("rebuilt fixture equals the committed fixture", read(V09_FIXTURE_PATH) === built.text);
check("rebuilt preregistration equals the committed preregistration", read(V09_PREREG_PATH) === built.preregText);

const preregBody: Record<string, unknown> = { ...prereg };
delete preregBody.preregistrationHash;
check("preregistration hash recomputes", sha256Text(stableJson(preregBody)) === prereg.preregistrationHash && prereg.preregistrationHash === fixture.preregistrationHash);
const fixtureBody: Record<string, unknown> = { ...(fixture as Fixture & Record<string, unknown>) };
delete fixtureBody.fixture_sha256;
check("fixture body hash recomputes", sha256Text(stableJson(fixtureBody)) === fixture.fixture_sha256);
check("preregistration file hash is recorded", sha256Text(built.preregText) === fixture.preregistration_file_sha256);
check("preregistration holds no result fields",
  !built.preregText.includes("\"totalOps\"") && !built.preregText.includes("\"verdict\"") && !built.preregText.includes("\"opsPerVerifiedOutcome\"")
  && !built.preregText.includes("\"verifiedOutcomes\""));
check("measurement repeats bit-exact", fixture.repeatability.match === true && fixture.repeatability.runs >= 2);

const agg = fixture.aggregate;
const flat = agg["flat"]!;
const v08 = agg["hierarchical-v0.8"]!;
const v09 = agg["hierarchical-v0.9"]!;
const cross = (a: Arm, b: Arm) => `${a.totalOps * b.verifiedOutcomes} < ${b.totalOps * a.verifiedOutcomes}`;
const beats = (a: Arm, b: Arm) => a.verifiedOutcomes > 0 && b.verifiedOutcomes > 0 && a.totalOps * b.verifiedOutcomes < b.totalOps * a.verifiedOutcomes;
const allArms = Object.values(agg);
const bitExact = allArms.every((arm) => arm.bitExact === true && arm.allVerified === true && arm.verifiedOutcomes === arm.tasks)
  && fixture.workloads.every((w) => w.arms.every((arm) => arm.bitExactMatches === arm.tasks * 16 && arm.cells === arm.bitExactMatches && arm.verifiedOutcomes === arm.tasks));
const probes = allArms.every((arm) => arm.v0ProbesRejected)
  && fixture.workloads.every((w) => w.arms.every((arm) => arm.memoryProbesRejected === arm.memoryProbesAdversarial
    && arm.memoryProbeCases.every((item) => item.passed && item.result === item.expect)));
const accounted = allArms.every((arm) => arm.channelsSumToTotal && arm.levels.reduce((sum, level) => sum + level.totalOps, 0) === arm.totalOps);
const parity = agg["v0.8-parity"]!.totalOps === v08.totalOps && agg["v0.8-parity"]!.interLevelOps === v08.interLevelOps;
const met = beats(v09, flat) && beats(v09, v08) && bitExact && probes && accounted && parity && v09.reuse !== null && v09.reuse.liveRejections === 0;
check("primary integer tests recompute",
  fixture.primary.beats_flat_test === cross(v09, flat) && fixture.primary.beats_v08_test === cross(v09, v08)
  && fixture.primary.beats_flat === beats(v09, flat) && fixture.primary.beats_v08 === beats(v09, v08));
check("verdict recomputes from the integer tests and the correctness gates", fixture.verdict === (met ? "MET" : "NOT MET"), fixture.verdict);
check("every arm is bit-exact and every outcome verified", bitExact);
check("every V0 probe and every memory probe is rejected, valid control accepted", probes);
check("every cost is counted: channels and scales sum to the total", accounted);
check("v0.8-parity arm reproduces V0.8 exactly", parity);
check("V0.8 cross-check: flat 5211 and V0.8 5742 per task match the V0.8 fixture",
  (() => {
    const old = JSON.parse(read("fixtures/capability/virtual-silicon-v0.8.json")) as { aggregate: { flat: { opsPerVerifiedOutcome: number }; hierarchical: { opsPerVerifiedOutcome: number } } };
    return flat.opsPerVerifiedOutcome === old.aggregate.flat.opsPerVerifiedOutcome && v08.opsPerVerifiedOutcome === old.aggregate.hierarchical.opsPerVerifiedOutcome
      && flat.opsPerVerifiedOutcome === 5211 && v08.opsPerVerifiedOutcome === 5742;
  })());

const reasonsWanted: Record<string, string> = {
  "poisoned-output": "witness",
  "poisoned-consistent": "witness",
  "stale-generation": "stale",
  "mismatched-condition": "condition",
  "mismatched-identity": "identity",
};
check("memory probes reject for the right reason",
  fixture.workloads.every((w) => w.arms.filter((arm) => arm.memoryProbeCases.length > 0).every((arm) => arm.memoryProbeCases.every((item) =>
    item.id === "valid-control" ? item.result === "accepted" : item.result === "rejected" && item.reasons.includes(reasonsWanted[item.id] ?? "?"))))
  && fixture.secondary.memory_probe_rejections.rejected === fixture.secondary.memory_probe_rejections.adversarial
  && fixture.secondary.memory_probe_rejections.adversarial > 0);
check("memory ledger constants are the sealed ones",
  MEMORY_CAPACITY === 8 && LOOKUP_OPS === 17 && WRITE_OPS === 101 && VIEW_WITNESS_OPS === 74 && VERIFY_OPS === 431
  && EVICT_OPS === 1 && LRU_TOUCH_OPS === 1 && CONDITION_KEY.join(",") === "7,1,16,1");
check("autonomy constants are the sealed ones",
  WARMUP_EPOCHS === 2 && THRESHOLD_NUMERATOR === 1 && THRESHOLD_DENOMINATOR === 4 && REPROBE_AFTER_EPOCHS === 2 && EVIDENCE_READ_OPS === 16 && DECISION_OPS === 6);

const schedule = buildVirtualSiliconV09Tasks();
check("schedule: three workloads, at least one no-repeat, epochs x tasks",
  WORKLOADS.length === 3
  && fixture.workloads.some((w) => w.kind === "no-repeat")
  && fixture.workloads.some((w) => w.kind === "repeat-heavy")
  && fixture.workloads.every((w) => w.tasks === EPOCHS * TASKS_PER_EPOCH && schedule[w.id as keyof typeof schedule].length === w.tasks)
  && fixture.secondary.no_repeat?.kind === "no-repeat");
check("secondary reporting is present",
  fixture.secondary.ablation.length === 3
  && typeof fixture.secondary.overhead_reduction.reduction_only_beats_flat === "boolean"
  && typeof fixture.secondary.overhead_reduction.statement === "string"
  && fixture.secondary.flat_memory_note.length > 0
  && v09.levels.length === 3);
check("epoch curve recorded for every epoch of every workload",
  fixture.workloads.every((w) => w.arms.find((arm) => arm.id === "hierarchical-v0.9")!.epochs.length === EPOCHS));
check("no new architectural level, Level 3 fold refused at the top",
  fixture.new_architectural_levels === 0 && v09.levels.map((level) => level.level).join(",") === "0,1,2");

const priorSeeds = new Set<number>([
  ...reservedSeeds(), ...BARRIER_FRESH_SEEDS, ...SUPERLINEAR_FRESH_SEEDS, ...ADAPTIVE_V2_FRESH_SEEDS, ...ADAPTIVE_V4_FRESH_SEEDS,
  ...REGIME_FRESH_SEEDS, ...V0_FRESH_SEEDS, ...V01_FRESH_SEEDS, ...V02_FRESH_SEEDS, ...V03_FRESH_SEEDS, ...V04_FRESH_SEEDS,
  ...V05_FRESH_SEEDS, ...V06_FRESH_SEEDS, ...V07_FRESH_SEEDS, ...V08_FRESH_SEEDS, 9, 13,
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
  if (!name.endsWith(".json") || name.startsWith("virtual-silicon-v0.9")) continue;
  collectSeeds(JSON.parse(read(`fixtures/capability/${name}`)), "", priorSeeds);
}
check("fresh seeds are disjoint from 9, 13, reserved seeds, prior schedules, and every fixture seed field",
  FRESH_SEEDS.length === 11
  && new Set(FRESH_SEEDS).size === FRESH_SEEDS.length
  && priorSeeds.has(9) && priorSeeds.has(13)
  && [...V08_FRESH_SEEDS].every((seed) => priorSeeds.has(seed))
  && FRESH_SEEDS.every((seed) => !priorSeeds.has(seed))
  && fixture.fresh_seeds.join(",") === [...FRESH_SEEDS].join(",")
  && prereg.fresh_seeds.join(",") === [...FRESH_SEEDS].join(","));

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
  "src/lib/capability/engine/virtual-silicon/suite-v09.ts",
  "src/components/capability/VirtualSiliconV09Section.tsx",
  V09_FIXTURE_PATH,
  V09_PREREG_PATH,
]);
const seedHits: string[] = [];
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src"), ...walk("hw")]) {
  if (seedAllow.has(rel)) continue;
  if (!/\.(ts|tsx|js|jsx|json|md|v|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
}
check("fresh seeds have no prior occurrence outside the V0.9 schedule", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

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
  "src/components/capability/VirtualSiliconV09Section.tsx",
  "src/components/capability/CustomerSavingsSection.tsx",
  "src/lib/capability/customer-savings.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v09.ts",
  "src/lib/capability/engine/virtual-silicon/self-memory-v09.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v09.ts",
  "src/lib/capability/engine/virtual-silicon/autonomy-v09.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v09.ts",
  "scripts/virtual-silicon-v0.9-benchmark.ts",
  "scripts/check-virtual-silicon-v0.9.ts",
  "scripts/check-virtual-silicon-v0.4.ts",
  "scripts/check-virtual-silicon-v0.5.ts",
  "scripts/check-virtual-silicon-v0.6.ts",
  "scripts/check-virtual-silicon-v0.7.ts",
  "scripts/check-virtual-silicon-v0.8.ts",
  V09_FIXTURE_PATH,
  V09_PREREG_PATH,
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
check("the diff stays inside the V0.9 files and the earlier allowlists", unexpected.length === 0, unexpected.join(", "));
const frozenTouched = [...changed].filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/")
  || (rel.startsWith("fixtures/capability/virtual-silicon-v0") && !rel.includes("v0.9"))
  || FROZEN_FILE_LIST.includes(rel));
check("Level 4, production RTL, and V0 through V0.8 fixtures and engines stay untouched", frozenTouched.length === 0, frozenTouched.join(", "));
const drifted = fixture.frozen_files.filter((item) => {
  if (sha256Text(read(item.path)) !== item.sha256) return true;
  try {
    execFileSync("git", ["diff", "--quiet", "origin/main", "--", item.path], { cwd: root, stdio: "ignore" });
    return false;
  } catch {
    return true;
  }
});
check("frozen fixture and engine bytes match origin/main", drifted.length === 0 && fixture.frozen_files.length === FROZEN_FILE_LIST.length, drifted.map((item) => item.path).join(", "));
const priorScripts = ["v0.4", "v0.5", "v0.6", "v0.7", "v0.8"].map((v) => execFileSync("git", ["diff", "origin/main", "--", `scripts/check-virtual-silicon-${v}.ts`], { cwd: root, encoding: "utf8" }));
check("prior check edits only add allowlist entries",
  priorScripts.every((text) => text.split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"))
    .every((line) => /laterMilestone|virtual-silicon-v0"\) && !rel\.includes\("v0\.[678]"\)/.test(line))));

let savingsThrew = false;
let savings: ReturnType<typeof buildCustomerSavings> | null = null;
try {
  savings = buildCustomerSavings();
} catch {
  savingsThrew = true;
}
const measured = savings?.measured.find((item) => item.milestone === "V0.9");
check("customer savings never throws and maps V0.9 through the frozen field map",
  !savingsThrew && measured !== undefined
  && measured.label === "proxy, not market price"
  && measured.verdict === fixture.verdict
  && savings!.rows.every((row) => row.milestone !== "V0.9")
  && savings!.unmapped.every((item) => item.milestone !== "V0.9"));
check("customer savings field map returns null on malformed input instead of throwing",
  (() => {
    try {
      return mapV09(null as unknown as Record<string, unknown>, V09_FIXTURE_PATH) === null
        && mapV09({}, V09_FIXTURE_PATH) === null
        && mapV09({ milestone: "V0.9", commercialization: { label: "x" } }, V09_FIXTURE_PATH) === null;
    } catch {
      return false;
    }
  })());
check("proxy framing is labeled and claims no revenue",
  fixture.commercialization.label === "proxy, not market price"
  && fixture.commercialization.customer_benefit.includes("No live customer billing is claimed")
  && !/revenue of|\$\d/.test(fixture.commercialization.customer_benefit));

check("boundaries hold",
  fixture.scp_stub.label === SCP_STUB_LABEL && SCP_STUB_LABEL.includes("4D-SCP STUB") && fixture.scp_stub.called === false && fixture.scp_stub.ops === 0
  && fixture.power === "needs real board" && fixture.acquisition_gate.line === "LOCKED, 0 of 5" && fixture.acquisition_gate.met === 0
  && fixture.level4_writes === false && fixture.phi === false && fixture.clinical_claims === false && fixture.software_simulation_only === true,
  `${fixture.power} / ${fixture.acquisition_gate.line}`);
check("roadmap: V0.9 CURRENT, V1.0 and V1.1 PROPOSED",
  fixture.roadmap.map((item) => `${item.code}:${item.mark}`).join(",") === "V0.9:CURRENT,V1.0:PROPOSED,V1.1:PROPOSED");

const section = read("src/components/capability/VirtualSiliconV09Section.tsx");
const proposal = read("src/components/capability/VirtualSiliconProposal.tsx");
const page = read("src/app/workbench/virtual-silicon/page.tsx");
const savingsSection = read("src/components/capability/CustomerSavingsSection.tsx");
const s = (v: unknown) => JSON.stringify(String(v));
const shown = [
  `hash: ${s(fixture.preregistrationHash)}`,
  `body: ${s(fixture.fixture_sha256)}`,
  `verdict: ${s(fixture.verdict)}`,
  `beatsFlatTest: ${s(fixture.primary.beats_flat_test)}`,
  `beatsV08Test: ${s(fixture.primary.beats_v08_test)}`,
  `seeds: ${s(fixture.fresh_seeds.join(", "))}`,
  `removed: ${s(fixture.secondary.overhead_reduction.overhead_ops_removed)}`,
  `fraction: ${s(fixture.secondary.reuse.fraction)}`,
  `statement: ${s(fixture.commercialization.customer_benefit)}`,
  ...["flat", "hierarchical-v0.8", "hierarchical-v0.9", "reduction-only", "memory-only", "no-autonomy"].map((id) => `id: ${s(id)}, label: `),
  ...["flat", "hierarchical-v0.8", "hierarchical-v0.9", "reduction-only", "memory-only", "no-autonomy"].map((id) => {
    const arm = agg[id]!;
    return `totalOps: ${s(arm.totalOps)}, per: ${s(arm.opsPerVerifiedOutcome)}, verified: ${s(`${arm.verifiedOutcomes}/${arm.tasks}`)}, interOps: ${s(arm.interLevelOps)}, interMessages: ${s(arm.interLevelMessages)}, l0: ${s(arm.levels[0]!.totalOps)}, l1: ${s(arm.levels[1]!.totalOps)}, l2: ${s(arm.levels[2]!.totalOps)}, proxy: ${s(arm.proxy.estimatedCostPerVerifiedOutcome)}`;
  }),
  ...fixture.workloads.flatMap((w) => w.arms.find((arm) => arm.id === "hierarchical-v0.9")!.epochs.map((e) =>
    `{ epoch: ${s(e.epoch)}, per: ${s(e.opsPerVerifiedOutcome)}, action: ${s(e.action)}, hits: ${s(e.childHits)} }`)),
];
const missing = shown.filter((bit) => !section.includes(bit));
check("workbench shows the V0.9 numbers exactly as recorded", missing.length === 0, missing.slice(0, 4).join(" | "));
check("workbench shows the V0.9 table, ablation, overhead, reuse, epoch curve, proxy, badge, and boundaries",
  section.includes("V0.9 — Adaptive multiscale execution")
  && section.includes("data-v09-verdict={verdict}")
  && section.includes("data-v09-arm={arm.id}")
  && section.includes("data-v09-ablation={arm.id}")
  && section.includes("data-v09-overhead")
  && section.includes("data-v09-reduction-beats-flat")
  && section.includes("data-v09-reuse-rate")
  && section.includes("data-v09-epoch-curve")
  && section.includes("data-v09-proxy")
  && section.includes("proxy, not market price")
  && section.includes("Flat has no memory")
  && section.includes("{SCP_STUB_LABEL}")
  && section.includes("4D-SCP stays unwired")
  && section.includes("needs real board")
  && section.includes("LOCKED, 0 of 5")
  && section.includes("Software simulation only")
  && section.includes("V1.0 would extend") === false
  && section.includes("Would extend the V0.9 bounded memory")
  && section.includes(V09_REPLAY_COMMAND)
  && section.includes(V09_CHECK_COMMAND)
  && page.includes('href="#v09-adaptive"')
  && page.includes("<VirtualSiliconV09Section />")
  && page.includes('href="#v08-supercluster"')
  && proposal.includes('{ code: "V0.9", name: "Adaptive multiscale execution", mark: "RECORDED" }')
  && proposal.includes('{ code: "V1.0", name: "Recursive verified memory", mark: "RECORDED" }')
  && proposal.includes('{ code: "V1.5", name: "Hardware correspondence", mark: "PROPOSED" }')
  && savingsSection.includes("data-measured-comparison"));

const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const surfaces = [...allow].filter((rel) => rel.includes("v09") || rel.includes("v0.9") || rel.includes("ustomer") || rel.includes("page.tsx") || rel.includes("ustomerSavings"));
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the V0.9 surfaces", tierHits.length === 0, tierHits.join(", "));
const clinicalHits = surfaces.filter((rel) => rel.includes("v09") || rel.includes("V09")).filter((rel) => /\bPHI\b(?! )|patient|diagnos/i.test(read(rel).replace(/No PHI|phi: false|"phi"|phi:/g, "")));
check("no PHI or clinical wording on the V0.9 surfaces", clinicalHits.length === 0, clinicalHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.[V09_REPLAY_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v0.9-benchmark.ts"
  && pkg.scripts?.[V09_CHECK_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v0.9.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v0.9 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v0.9 (${n} checks)`);
