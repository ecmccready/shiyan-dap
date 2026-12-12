/**
 * TEST ONLY. Virtual Silicon V0 is a software cell simulation.
 * It checks geometry, the sealed pre-registration, bit-exact replay, causal memory,
 * probe rejection, cost accounting, the 4D-SCP stub label, and the workbench wording.
 * Run: npm run check:virtual-silicon-v0
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { FRESH_SEEDS as ADAPTIVE_V2_FRESH_SEEDS, PRIOR_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v2";
import { FRESH_SEEDS as ADAPTIVE_V4_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v4-suite";
import { FRESH_SEEDS as ADAPTIVE_V3_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/regime-suite";
import { FRESH_SEEDS as BARRIER_FRESH_SEEDS } from "../src/lib/capability/engine/barrier-node-suite";
import { EXCLUDED_SEEDS as SUPERLINEAR_EXCLUDED_SEEDS, FRESH_SEEDS as SUPERLINEAR_FRESH_SEEDS } from "../src/lib/capability/engine/superlinear-leverage";
import { BARRIER_DECLARED, demonstrateBarrierNode } from "../src/lib/capability/engine/barrier-node";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { assertTetrahedralGeometry, declaredCellCosts, eulerCharacteristic } from "../src/lib/capability/engine/virtual-silicon/cell";
import { SCP_STUB_LABEL, SCP_STUB_OPS, scpStubRoundTrip } from "../src/lib/capability/engine/virtual-silicon/scp-stub";
import { FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite";
import {
  LEVERAGE_FORMULA,
  V0_CHECK_COMMAND,
  V0_FIXTURE_PATH,
  V0_PREREG_PATH,
  V0_REPLAY_COMMAND,
  V0_STATUS,
  buildVirtualSiliconV0Fixture,
  preregistrationBody,
  round12,
} from "../src/lib/capability/engine/virtual-silicon/benchmark";

const BODY_SHA256 = "333eb16c69f18f33bd0df9f165e99756484184e7e6e0e1bf1b514079a4b54e2f";
const FILE_SHA256 = "bf6fdca11b2e418d3bb7701548a72e3620f6d331cd19854b5041250ef3ec7fb2";
const PREREGISTRATION_SHA256 = "cc1e8658d40d4792c8b4cc13077adc1fde1e01166dfe06bc5131fb9bc8967254";
const PREREGISTRATION_FILE_SHA256 = "20dd0ee48eadce8199178082a308c657376e8758f5df0d287a174f638e371981";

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

assertTetrahedralGeometry();
const costs = declaredCellCosts();
check("tetrahedral geometry is 4 vertices, 6 edges, 4 faces", costs.edgeMessages === 6 && eulerCharacteristic() === 2 && costs.computeOps === 229);
check("Euler characteristic is V - E + F = 2", eulerCharacteristic() === 4 - 6 + 4 && eulerCharacteristic() === 2);

const stub = scpStubRoundTrip([3, 9, 9, 1]);
check("4D-SCP stub is labeled and bit-exact",
  stub.label === SCP_STUB_LABEL
  && stub.label.includes("4D-SCP STUB")
  && stub.label.includes("not the RTL 4D-SCP hardware")
  && stub.isRtlHardware === false
  && stub.wiredToProduction === false
  && stub.compressionBytesClaimed === false
  && stub.ops === SCP_STUB_OPS
  && stub.encodedIntegers === 5
  && stub.rawIntegers === 4
  && stub.decoded.join(",") === "3,9,9,1");

const built = buildVirtualSiliconV0Fixture();
const again = buildVirtualSiliconV0Fixture();
const fixtureText = read(V0_FIXTURE_PATH);
const preregText = read(V0_PREREG_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash && built.preregHash === again.preregHash && built.fileSha256 === again.fileSha256);
check("committed fixture and preregistration match the replay", fixtureText === built.text && preregText === built.preregText);
check("body, file, and preregistration hashes are the committed values",
  built.hash === BODY_SHA256
  && sha(fixtureText) === FILE_SHA256
  && built.fileSha256 === FILE_SHA256
  && built.preregHash === PREREGISTRATION_SHA256
  && sha(preregText) === PREREGISTRATION_FILE_SHA256);

const prereg = JSON.parse(preregText) as {
  preregistrationHash: string;
  results_forbidden_in_this_file: boolean;
  fresh_seeds: number[];
  tasks: { taskId: string; seed: number; outcome?: number }[];
  scp_stub: { label: string; is_rtl_hardware: boolean; wired_to_production: boolean; compression_bytes_claimed: boolean };
  geometry: { vertices: number; edges: number; faces: number; euler: number };
  cost_rules: { leverage: string; total_ops: string; computations_avoided: string };
};
const preregBody = JSON.parse(preregText) as Record<string, unknown>;
delete preregBody.preregistrationHash;
check("preregistration hash was sealed before the measured results",
  sha256Text(stableJson(preregBody)) === PREREGISTRATION_SHA256
  && prereg.preregistrationHash === PREREGISTRATION_SHA256
  && stableJson(preregBody) === stableJson(preregistrationBody(
    prereg.tasks.map((task, taskIndex) => {
      const full = JSON.parse(preregText) as { tasks: Array<{ features: [number, number, number, number]; futureProbe: [number, number, number, number]; pass: number; seed: number; signature: string; unique: number; taskId: string; taskIndex: number }> };
      const item = full.tasks[taskIndex]!;
      return {
        taskId: item.taskId,
        taskIndex: item.taskIndex,
        pass: item.pass,
        seed: item.seed,
        unique: item.unique,
        features: item.features,
        signature: item.signature,
        futureProbe: item.futureProbe,
      };
    }),
  ))
  && prereg.results_forbidden_in_this_file === true
  && !("totalOps" in prereg)
  && !("leverageVsBaseline" in prereg)
  && prereg.tasks.every((task) => task.outcome === undefined)
  && prereg.cost_rules.leverage === LEVERAGE_FORMULA
  && prereg.scp_stub.label === SCP_STUB_LABEL
  && prereg.scp_stub.is_rtl_hardware === false
  && prereg.geometry.vertices === 4
  && prereg.geometry.edges === 6
  && prereg.geometry.faces === 4
  && prereg.geometry.euler === 2);

type Row = {
  taskId: string;
  taskIndex: number;
  pass: number;
  seed: number;
  signature: string;
  reused: boolean;
  stored: boolean;
  probeRejected: boolean;
  futureProbeMiss: boolean;
  newestVisibleTaskIndex: number;
  bitExact: boolean;
  outcome: number;
  state: [number, number, number, number];
  computeOps: number;
  edgeMessages: number;
  communicationOps: number;
  memoryStore: number;
  memoryRetrieve: number;
  memoryVerify: number;
  barrierLoopOps: number;
  scpStubOps: number;
  computationsAvoided: number;
  totalOps: number;
  candidateX: number | null;
  barrierAdmit: boolean;
};

type Config = {
  id: "baseline" | "barrier" | "scp-stub" | "integrated";
  label: string;
  barrier: boolean;
  scpStub: boolean;
  scpStubLabel: string | null;
  totalOps: number;
  computeOps: number;
  edgeMessages: number;
  communicationOps: number;
  memoryOps: number;
  memoryUsageOps: { store: number; retrieve: number; verify: number };
  barrierLoopOps: number;
  scpStubOps: number;
  computationsAvoided: number;
  communicationOverhead: { edgeMessages: number; communicationOps: number; percentOfTotal: number };
  correctness: {
    verifiedOutcomes: number;
    totalTasks: number;
    bitExactMatches: number;
    bitExactMatchRate: number;
    probesRejected: number;
    probeRejectionRate: number;
  };
  opsPerVerifiedOutcome: number;
  leverageVsBaseline: number;
  reused: number;
  stored: number;
};

const fixture = JSON.parse(fixtureText) as {
  status: string;
  power: string;
  physical_fpga: boolean;
  physical_asic: boolean;
  phi: boolean;
  clinical_claims: boolean;
  level4_writes: boolean;
  scp_wired_to_production: boolean;
  scp_is_rtl_hardware: boolean;
  acquisition_gate: { status: string; met: number; of: number; line: string };
  preregistrationHash: string;
  preregistration_file_sha256: string;
  fixture_sha256: string;
  fresh_seeds: number[];
  cell_geometry: { vertices: number; edges: number; faces: number; euler: number };
  leverage_formula: string;
  scp_stub: { label: string; is_rtl_hardware: boolean; wired_to_production: boolean; compression_bytes_claimed: boolean; ops_per_enabled_task: number };
  suite: { tasks: number; cold_tasks: number; repeat_tasks: number };
  configurations: Config[];
  rows: Record<Config["id"], Row[]>;
  replay: { command: string; check: string };
  barrier_contract_demonstration: Record<string, boolean>;
};

check("fixture status is the software simulation", fixture.status === V0_STATUS && fixture.status === "IMPLEMENTED — SOFTWARE SIMULATION");
check("power, acquisition gate, and physical claims stay bounded",
  fixture.power === "needs real board"
  && fixture.acquisition_gate.line === "LOCKED, 0 of 5"
  && fixture.acquisition_gate.met === 0
  && fixture.acquisition_gate.of === 5
  && fixture.physical_fpga === false
  && fixture.physical_asic === false
  && fixture.phi === false
  && fixture.clinical_claims === false
  && fixture.level4_writes === false
  && fixture.scp_wired_to_production === false
  && fixture.scp_is_rtl_hardware === false);
check("fixture records the sealed hashes, geometry, seeds, and replay command",
  fixture.preregistrationHash === PREREGISTRATION_SHA256
  && fixture.preregistration_file_sha256 === PREREGISTRATION_FILE_SHA256
  && fixture.fixture_sha256 === BODY_SHA256
  && fixture.cell_geometry.vertices === 4
  && fixture.cell_geometry.edges === 6
  && fixture.cell_geometry.faces === 4
  && fixture.cell_geometry.euler === 2
  && fixture.fresh_seeds.join(",") === [...FRESH_SEEDS].join(",")
  && fixture.replay.command === V0_REPLAY_COMMAND
  && fixture.replay.check === V0_CHECK_COMMAND
  && fixture.leverage_formula === LEVERAGE_FORMULA
  && fixture.scp_stub.label === SCP_STUB_LABEL
  && fixture.scp_stub.ops_per_enabled_task === SCP_STUB_OPS
  && fixture.suite.tasks === 64
  && fixture.suite.cold_tasks === 16
  && fixture.suite.repeat_tasks === 48);

const demonstration = demonstrateBarrierNode();
check("BarrierNode v1 contract demonstration still holds",
  Object.values(demonstration).every((value) => value === true)
  && Object.values(fixture.barrier_contract_demonstration).every((value) => value === true)
  && BARRIER_DECLARED.expectedBarrierLoopOpsPerTask === 46);

const order = ["baseline", "barrier", "scp-stub", "integrated"] as const;
check("four configurations are present in order", fixture.configurations.map((config) => config.id).join(",") === order.join(","));

const baselineRows = fixture.rows.baseline;
const problems: string[] = [];
for (const id of order) {
  const config = fixture.configurations.find((item) => item.id === id);
  const rows = fixture.rows[id];
  if (!config || !rows) {
    problems.push(`${id} missing`);
    continue;
  }
  const memoryOps = config.memoryUsageOps.store + config.memoryUsageOps.retrieve + config.memoryUsageOps.verify;
  const parts = config.computeOps + config.communicationOps + memoryOps + config.barrierLoopOps + config.scpStubOps;
  if (parts !== config.totalOps || memoryOps !== config.memoryOps) problems.push(`${id} aggregate`);
  if (config.communicationOverhead.edgeMessages !== config.edgeMessages || config.communicationOverhead.communicationOps !== config.communicationOps) {
    problems.push(`${id} communication`);
  }
  if (config.correctness.totalTasks !== rows.length || config.correctness.verifiedOutcomes !== rows.length || config.correctness.probesRejected !== rows.length || config.correctness.bitExactMatches !== rows.length) {
    problems.push(`${id} correctness counts`);
  }
  if (config.correctness.bitExactMatchRate !== 1 || config.correctness.probeRejectionRate !== 1) problems.push(`${id} rates`);
  if (config.opsPerVerifiedOutcome !== round12(config.totalOps / config.correctness.verifiedOutcomes)) problems.push(`${id} ops per outcome`);
  const leverage = (config.correctness.verifiedOutcomes / config.totalOps) / (fixture.configurations[0]!.correctness.verifiedOutcomes / fixture.configurations[0]!.totalOps);
  if (config.leverageVsBaseline !== round12(leverage)) problems.push(`${id} leverage`);
  if (config.scpStub && config.scpStubLabel !== SCP_STUB_LABEL) problems.push(`${id} stub label`);
  if (!config.scpStub && config.scpStubLabel !== null) problems.push(`${id} unexpected stub label`);
  const seen = new Map<string, number>();
  rows.forEach((row, index) => {
    const rowParts = row.computeOps + row.communicationOps + row.memoryStore + row.memoryRetrieve + row.memoryVerify + row.barrierLoopOps + row.scpStubOps;
    if (rowParts !== row.totalOps) problems.push(`${id} ${row.taskId} total`);
    if (row.taskIndex !== index || row.newestVisibleTaskIndex >= row.taskIndex || !row.futureProbeMiss || !row.probeRejected || !row.bitExact) {
      problems.push(`${id} ${row.taskId} causal`);
    }
    if (!(FRESH_SEEDS as readonly number[]).includes(row.seed)) problems.push(`${id} ${row.taskId} seed`);
    const base = baselineRows[index];
    if (!base || row.outcome !== base.outcome || row.state.join(",") !== base.state.join(",")) problems.push(`${id} ${row.taskId} bit-exact`);
    if (config.barrier) {
      if (row.barrierLoopOps !== 46 || row.barrierAdmit !== true || row.candidateX !== 0) problems.push(`${id} ${row.taskId} barrier`);
    } else if (row.barrierLoopOps !== 0 || row.candidateX !== null || row.reused || row.stored) {
      problems.push(`${id} ${row.taskId} barrier off`);
    }
    if (row.scpStubOps !== (config.scpStub ? SCP_STUB_OPS : 0)) problems.push(`${id} ${row.taskId} stub ops`);
    if (row.reused) {
      const prior = seen.get(row.signature);
      if (prior === undefined || prior >= index) problems.push(`${id} ${row.taskId} reuse without a prior record`);
      if (row.computationsAvoided !== costs.computeOps || row.computeOps !== 0 || row.communicationOps !== 0 || row.edgeMessages !== 0) {
        problems.push(`${id} ${row.taskId} avoided`);
      }
    } else if (row.computationsAvoided !== 0 || row.computeOps !== costs.computeOps || row.edgeMessages !== 6 || row.communicationOps !== 12) {
      problems.push(`${id} ${row.taskId} full compute`);
    }
    if (row.stored) {
      if (seen.has(row.signature)) problems.push(`${id} ${row.taskId} duplicate store`);
      seen.set(row.signature, index);
    } else if (config.barrier && seen.has(row.signature) && !row.reused) {
      problems.push(`${id} ${row.taskId} ignored a stored record`);
    }
  });
  if (config.reused !== rows.filter((row) => row.reused).length || config.stored !== rows.filter((row) => row.stored).length) {
    problems.push(`${id} reuse totals`);
  }
  const channel = (key: keyof Row) => rows.reduce((total, row) => total + Number(row[key]), 0);
  if (channel("computeOps") !== config.computeOps || channel("communicationOps") !== config.communicationOps || channel("edgeMessages") !== config.edgeMessages || channel("memoryStore") !== config.memoryUsageOps.store || channel("memoryRetrieve") !== config.memoryUsageOps.retrieve || channel("memoryVerify") !== config.memoryUsageOps.verify || channel("barrierLoopOps") !== config.barrierLoopOps || channel("scpStubOps") !== config.scpStubOps || channel("computationsAvoided") !== config.computationsAvoided || channel("totalOps") !== config.totalOps) {
    problems.push(`${id} channel sum`);
  }
}
check("cost accounting, causal memory, probe rejection, and bit-exact matches hold for all four configurations", problems.length === 0, problems.slice(0, 8).join(", "));

const forbiddenSeeds = new Set<number>([
  ...PRIOR_SEEDS,
  ...ADAPTIVE_V2_FRESH_SEEDS,
  ...ADAPTIVE_V3_FRESH_SEEDS,
  ...ADAPTIVE_V4_FRESH_SEEDS,
  ...SUPERLINEAR_EXCLUDED_SEEDS,
  ...SUPERLINEAR_FRESH_SEEDS,
  ...BARRIER_FRESH_SEEDS,
  137,
]);
check("fresh seeds are new and are not reserved seeds",
  FRESH_SEEDS.length === 4
  && new Set(FRESH_SEEDS).size === 4
  && FRESH_SEEDS.every((seed) => !forbiddenSeeds.has(seed))
  && prereg.fresh_seeds.join(",") === [...FRESH_SEEDS].join(","));

function walk(rel: string): string[] {
  const abs = join(root, rel);
  if (!statSync(abs).isDirectory()) return [rel];
  const out: string[] = [];
  for (const name of readdirSync(abs)) {
    const child = `${rel}/${name}`;
    if (statSync(join(root, child)).isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}

const seedAllow = new Set([
  "src/lib/capability/engine/virtual-silicon/suite.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  V0_FIXTURE_PATH,
  V0_PREREG_PATH,
]);
seedAllow.add("fixtures/capability/ar-6-p1.json"); // agent-runtime AR-6: its measured floats happen to contain these seeds' digits; they are not seeds
seedAllow.add("fixtures/capability/ar-6.1.json"); // agent-runtime AR-6.1: its measured floats happen to contain these seeds' digits; they are not seeds
seedAllow.add("fixtures/capability/ar-6.1-p1.json"); // agent-runtime AR-6.1: its measured floats happen to contain these seeds' digits; they are not seeds
const seedHits: string[] = [];
for (const rel of ["fixtures/capability/ar-6.1a.json", "fixtures/capability/ar-6.1a-p1.json", "fixtures/capability/ar-6.1a-durable-memory-only.json", "fixtures/capability/ar-6.1a-durable-current.json", "fixtures/capability/ar-6.1a-durable-adaptive.json", "fixtures/capability/ar-6.1a-r1-p1.json", "fixtures/capability/ar-6.1a-r1-durable-memory-only.json", "fixtures/capability/ar-6.1a-r1-durable-current.json", "fixtures/capability/ar-6.1a-r1-durable-adaptive.json"]) seedAllow.add(rel); // agent-runtime AR-6.1a: its measured floats and checksums happen to contain these seeds' digits; they are not seeds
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
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src")]) {
  if (seedAllow.has(rel)) continue;
  if (!/\.(ts|tsx|js|jsx|json|md|v|py|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) {
    if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
  }
}
check("fresh seeds have no prior occurrence outside the V0 files", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

const importEngine = /from\s+["'][^"']*virtual-silicon|import\s*\(\s*["'][^"']*virtual-silicon|require\s*\(\s*["'][^"']*virtual-silicon/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((item) => routeFile.test(item)), ...walk("src/lib/level4")]) {
  if (importEngine.test(read(rel))) importers.push(rel);
}
import { SCP4D_SHADOW_PAGE, SCP4D_SHADOW_LINE } from "./scp4d-shadow-paths"; if (importers.includes(SCP4D_SHADOW_PAGE) && !importEngine.test(read(SCP4D_SHADOW_PAGE).split("\n").filter((l) => !SCP4D_SHADOW_LINE.test(l)).join("\n"))) importers.splice(importers.indexOf(SCP4D_SHADOW_PAGE), 1); // agent-runtime family guard (SCP4D_SHADOW): the page only imports the declared aethel.scp-shadow/1 panel (not the virtual-silicon engine); checked by scripts/check-scp4d-shadow-wiring.ts
check("no production route or Level 4 file imports the virtual-silicon engine or types", importers.length === 0, importers.join(", "));

const page = read("src/app/workbench/virtual-silicon/page.tsx");
const component = read("src/components/capability/VirtualSiliconProposal.tsx");
const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("workbench shows V0 implemented and V1 through V4 proposed",
  component.includes("IMPLEMENTED — SOFTWARE SIMULATION")
  && component.includes('id: "V0"')
  && component.includes('status: "IMPLEMENTED"')
  && ["V1", "V2", "V3", "V4"].every((id) => {
    const start = component.indexOf(`id: "${id}"`);
    const next = id === "V4" ? component.indexOf("const CONFIGURATIONS", start) : component.indexOf(`id: "V${Number(id.slice(1)) + 1}"`, start + 4);
    const block = start >= 0 && next > start ? component.slice(start, next) : "";
    return block.includes('status: "PROPOSED"') && !block.includes("IMPLEMENTED");
  })
  && page.includes("PROPOSED / NOT YET IMPLEMENTED")
  && page.includes("IMPLEMENTED — SOFTWARE SIMULATION"));
check("workbench shows the measured totals, hashes, geometry, and replay command",
  component.includes("16192")
  && component.includes("8400")
  && component.includes("17408")
  && component.includes("9616")
  && component.includes("1.927619047619")
  && component.includes("0.930147058824")
  && component.includes("1.683860232945")
  && component.includes(PREREGISTRATION_SHA256)
  && component.includes(PREREGISTRATION_FILE_SHA256)
  && component.includes(BODY_SHA256)
  && component.includes(FILE_SHA256)
  && component.includes("V - E + F = 2")
  && component.includes(V0_REPLAY_COMMAND)
  && component.includes("4D-SCP STUB")
  && component.includes("not the RTL 4D-SCP hardware"));
check("package scripts are wired",
  pkg.scripts?.[V0_REPLAY_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v0-benchmark.ts"
  && pkg.scripts?.[V0_CHECK_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v0.ts");

const tierWord = /\bLayer\b/i;
const surfaces = [
  "src/lib/capability/engine/virtual-silicon/cell.ts",
  "src/lib/capability/engine/virtual-silicon/memory.ts",
  "src/lib/capability/engine/virtual-silicon/scp-stub.ts",
  "src/lib/capability/engine/virtual-silicon/suite.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark.ts",
  "scripts/virtual-silicon-v0-benchmark.ts",
  "scripts/check-virtual-silicon-v0.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/app/workbench/virtual-silicon/page.tsx",
  "README.md",
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the V0 surfaces", tierHits.length === 0, tierHits.join(", "));

if (failed) {
  console.log(`FAIL check-virtual-silicon-v0 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v0 (${n} checks)`);
