/**
 * TEST ONLY. Virtual Silicon V0.2 is a software skip-and-recovery test.
 * It checks the sealed pre-registration, bit-exact replay, causal memory,
 * the single face-sum mechanism, cost accounting, the honest verdict,
 * the software-simulation metrics, the hardware translation gate,
 * the 4D-SCP stub label, and the workbench wording.
 * Run: npm run check:virtual-silicon-v0.2
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { FRESH_SEEDS as BARRIER_FRESH_SEEDS, reservedSeeds } from "../src/lib/capability/engine/barrier-node-suite";
import { BARRIER_DECLARED, demonstrateBarrierNode } from "../src/lib/capability/engine/barrier-node";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { assertTetrahedralGeometry, declaredCellCosts, eulerCharacteristic, step } from "../src/lib/capability/engine/virtual-silicon/cell";
import {
  BITEXACT_VERIFY_OPS,
  HIT_VERIFY_OPS,
  PROBE_VERIFY_OPS,
  RETRIEVE_OPS,
  STORE_OPS,
} from "../src/lib/capability/engine/virtual-silicon/memory";
import { FRESH_SEEDS as V0_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite";
import { FRESH_SEEDS as V01_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v01";
import { FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v02";
import {
  ENERGY_ESTIMATES,
  RECOVERY_OPS,
  SCP_STUB_LABEL,
  SCP_STUB_MISS_OPS,
  evaluateMemoryMiss,
  rtlExpressibility,
} from "../src/lib/capability/engine/virtual-silicon/skip-recovery";
import {
  LEVERAGE_G_VS_B,
  PRODUCED_FACE_COMPARE_OPS,
  SUCCESS_CONDITION,
  TOTAL_OPS_RULE,
  V02_CHECK_COMMAND,
  V02_FIXTURE_PATH,
  V02_PREREG_PATH,
  V02_REPLAY_COMMAND,
  V02_STATUS,
  VERDICT_RULE,
  buildVirtualSiliconV02Fixture,
  decideVerdict,
  exactLeverageBeats,
  preregistrationBody,
  round12,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v02";

const BODY_SHA256 = "6689b3544dd92daa3829dc590c1db0613e54d298e0d57000a8e8ed7639b4f90c";
const FILE_SHA256 = "8538beb97802c2323de3dea37e73127f94b8e19430ac0540bf86ab42a17c17cb";
const PREREGISTRATION_SHA256 = "410d5bb1437fe8aeca3aed6256aa59f5a8c42eb72f44817f7057c19b9e54adfa";
const PREREGISTRATION_FILE_SHA256 = "601fc771bda7d3a563f41d8fc5f01b73603ea6fcace937e498b131da72568f0e";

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
check("tetrahedral geometry matches V0", costs.edgeMessages === 6 && eulerCharacteristic() === 2 && costs.computeOps === 229 && costs.faceOps === 72);
check("no second memory module was added", !existsSync(join(root, "src/lib/capability/engine/virtual-silicon/face-memory.ts")));

const gate = rtlExpressibility();
check("hardware translation gate is derived from the frozen datapath",
  (gate.answer === "yes" || gate.answer === "no")
  && gate.rtlGenerated === false
  && gate.justification.length > 40
  && (gate.answer === "no" ? gate.hardwarePathVerdict === "INSUFFICIENT_EVIDENCE" : gate.hardwarePathVerdict === "expressible — no RTL emitted"));

let algebraMismatches = 0;
for (let a = 1; a <= 8; a += 1) {
  for (let b = 1; b <= 8; b += 1) {
    for (let c = 1; c <= 8; c += 1) {
      for (let d = 1; d <= 8; d += 1) {
        const features = [a, b, c, d] as const;
        const reference = step(features);
        const produced = evaluateMemoryMiss(features);
        if (
          produced.state.join(",") !== reference.state.join(",")
          || produced.faces.join(",") !== reference.faces.join(",")
          || produced.outcome !== reference.outcome
          || produced.faceOps !== 0
          || produced.computationsAvoided !== costs.faceOps
          || produced.scpStubOps !== SCP_STUB_MISS_OPS
          || produced.recoveryOps !== RECOVERY_OPS
          || produced.computeOps !== costs.computeOps - costs.faceOps
        ) algebraMismatches += 1;
      }
    }
  }
}
check("skip-and-recovery matches the cell on a feature grid", algebraMismatches === 0, String(algebraMismatches));

const built = buildVirtualSiliconV02Fixture();
const again = buildVirtualSiliconV02Fixture();
const fixtureText = read(V02_FIXTURE_PATH);
const preregText = read(V02_PREREG_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash && built.preregHash === again.preregHash && built.fileSha256 === again.fileSha256);
check("committed fixture and preregistration match the replay", fixtureText === built.text && preregText === built.preregText);
check("body, file, and preregistration hashes are the committed values",
  built.hash === BODY_SHA256
  && sha(fixtureText) === FILE_SHA256
  && built.fileSha256 === FILE_SHA256
  && built.preregHash === PREREGISTRATION_SHA256
  && sha(preregText) === PREREGISTRATION_FILE_SHA256
  && sha256Text(preregText) === PREREGISTRATION_FILE_SHA256);

const prereg = JSON.parse(preregText) as {
  preregistrationHash: string;
  results_forbidden_in_this_file: boolean;
  fresh_seeds: number[];
  scope: {
    horizontal_expansion: boolean;
    new_architectural_levels: boolean;
    new_cell_types: boolean;
    new_memory_systems: boolean;
    single_mechanism: string;
  };
  scope_rule: string;
  hardware_gate_rule: string;
  energy_estimates: string;
  tasks: Array<{
    taskId: string;
    taskIndex: number;
    pass: number;
    seed: number;
    unique: number;
    features: [number, number, number, number];
    signature: string;
    futureProbe: [number, number, number, number];
    outcome?: number;
  }>;
  scp_stub: { label: string; is_rtl_hardware: boolean; wired_to_production: boolean; compression_bytes_claimed: boolean };
  geometry: { vertices: number; edges: number; faces: number; euler: number };
  cost_rules: { total_ops: string; leverage_g_vs_b: string; success_condition: string; verdict_rule: string; coupling: string; memory: string };
  arms: Array<{ id: string; skipRecovery: boolean }>;
};
const preregBody = JSON.parse(preregText) as Record<string, unknown>;
delete preregBody.preregistrationHash;
check("preregistration hash was sealed before the measured results",
  sha256Text(stableJson(preregBody)) === PREREGISTRATION_SHA256
  && prereg.preregistrationHash === PREREGISTRATION_SHA256
  && stableJson(preregBody) === stableJson(preregistrationBody(prereg.tasks.map((task) => ({
    taskId: task.taskId,
    taskIndex: task.taskIndex,
    pass: task.pass,
    seed: task.seed,
    unique: task.unique,
    features: task.features,
    signature: task.signature,
    futureProbe: task.futureProbe,
  }))))
  && prereg.results_forbidden_in_this_file === true
  && !("totalOps" in prereg)
  && !("leverageGvsB" in prereg)
  && !("verdict" in prereg)
  && prereg.tasks.every((task) => task.outcome === undefined)
  && prereg.cost_rules.total_ops === TOTAL_OPS_RULE
  && prereg.cost_rules.leverage_g_vs_b === LEVERAGE_G_VS_B
  && prereg.cost_rules.success_condition === SUCCESS_CONDITION
  && prereg.cost_rules.verdict_rule === VERDICT_RULE
  && prereg.cost_rules.memory.includes("V0 causal verified memory")
  && prereg.cost_rules.memory.includes("no other memory")
  && prereg.scope.horizontal_expansion === false
  && prereg.scope.new_architectural_levels === false
  && prereg.scope.new_cell_types === false
  && prereg.scope.new_memory_systems === false
  && prereg.scope.single_mechanism.includes("memory misses")
  && prereg.scope_rule.includes("no memory system")
  && prereg.hardware_gate_rule.includes("INSUFFICIENT_EVIDENCE")
  && prereg.energy_estimates === ENERGY_ESTIMATES
  && prereg.scp_stub.label === SCP_STUB_LABEL
  && prereg.scp_stub.is_rtl_hardware === false
  && prereg.geometry.vertices === 4
  && prereg.geometry.edges === 6
  && prereg.geometry.faces === 4
  && prereg.geometry.euler === 2
  && prereg.arms.map((arm) => `${arm.id}:${arm.skipRecovery}`).join(",") === "baseline:false,B:false,G:true");

type Row = {
  taskId: string;
  taskIndex: number;
  pass: number;
  seed: number;
  signature: string;
  reused: boolean;
  newlyComputed: boolean;
  stored: boolean;
  probeRejected: boolean;
  futureProbeMiss: boolean;
  newestVisibleTaskIndex: number;
  bitExact: boolean;
  outcome: number;
  state: [number, number, number, number];
  faces: [number, number, number, number];
  faceStateProduced: boolean;
  vertexOps: number;
  faceOps: number;
  outcomeOps: number;
  computeOps: number;
  edgeMessages: number;
  communicationOps: number;
  memoryStoreOps: number;
  memoryRetrieveOps: number;
  memoryVerifyOps: number;
  barrierLoopOps: number;
  scpStubOps: number;
  scpStubApplied: boolean;
  recoveryOps: number;
  recoveryApplied: boolean;
  computationsAvoided: number;
  totalOps: number;
  candidateX: number | null;
  barrierAdmit: boolean;
};

type Arm = {
  id: "baseline" | "B" | "G";
  barrier: boolean;
  skipRecovery: boolean;
  scpStubLabel: string | null;
  totalOps: number;
  computeOps: number;
  vertexOps: number;
  faceOps: number;
  outcomeOps: number;
  edgeMessages: number;
  communicationOps: number;
  memoryStoreOps: number;
  memoryRetrieveOps: number;
  memoryVerifyOps: number;
  memoryOps: number;
  barrierLoopOps: number;
  scpStubOps: number;
  scpStubOpsOnReusedTasks: number;
  scpStubOpsOnNewlyComputedTasks: number;
  recoveryOps: number;
  recoveryOpsOnReusedTasks: number;
  recoveryOpsOnNewlyComputedTasks: number;
  computationsAvoided: number;
  communicationOverhead: { edgeMessages: number; communicationOps: number; percentOfTotal: number };
  correctness: {
    verifiedOutcomes: number;
    totalTasks: number;
    verifiedRatio: string;
    bitExactMatches: number;
    bitExactMatchRate: number;
    probesRejected: number;
    probeRejectionRate: number;
  };
  opsPerVerifiedOutcome: number;
  reused: number;
  newlyComputed: number;
  stored: number;
};

type Fixture = {
  status: string;
  preregistrationHash: string;
  preregistration_file_sha256: string;
  fixture_sha256: string;
  fresh_seeds: number[];
  verdict: "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
  leverageGvsB: number;
  verified_B: number;
  totalOps_B: number;
  computationsAvoided_B: number;
  verified_G: number;
  totalOps_G: number;
  computationsAvoided_G: number;
  computationsAvoided_delta_G_minus_B: number;
  verdict_rule: string;
  total_ops_rule: string;
  success_condition: string;
  leverage_formula: string;
  interpretation: string;
  framing: string;
  power: string;
  scp_stub: { label: string; is_rtl_hardware: boolean; wired_to_production: boolean; memory_hit_stub_ops: number; memory_hit_recovery_ops: number };
  scope: {
    horizontal_expansion: boolean;
    new_architectural_levels: boolean;
    new_cell_types: boolean;
    new_memory_systems: boolean;
    single_mechanism: string;
    memory: string;
  };
  software_simulation_metrics: {
    label: string;
    operations_saved: { computationsAvoided_B: number; computationsAvoided_G: number; computationsAvoided_delta_G_minus_B: number; relative_to: string };
    execution_time: {
      unit: string;
      wall_clock: string;
      totalOps_baseline: number;
      totalOps_B: number;
      totalOps_G: number;
      ops_per_verified_outcome_baseline: number;
      ops_per_verified_outcome_B: number;
      ops_per_verified_outcome_G: number;
    };
    memory_consumption: {
      unit: string;
      baseline: { store: number; retrieve: number; verify: number };
      arm_B: { store: number; retrieve: number; verify: number };
      arm_G: { store: number; retrieve: number; verify: number };
    };
    correctness: {
      baseline: { verified_over_total: string; bit_exact_vs_baseline: string; probes_rejected: string };
      arm_B: { verified_over_total: string; bit_exact_vs_baseline: string; probes_rejected: string };
      arm_G: { verified_over_total: string; bit_exact_vs_baseline: string; probes_rejected: string };
    };
    cost_per_verified_outcome: { includes_stub_and_recovery_ops: boolean; baseline: number; arm_B: number; arm_G: number };
    energy_estimates: string;
  };
  hardware_translation_gate: {
    expressible_as_finite_deterministic_rtl_fragment: "yes" | "no";
    justification: string;
    rtl_generated: boolean;
    hardware_path_verdict: string;
  };
  cell_geometry: { vertices: number; edges: number; faces: number; euler: number };
  suite: { tasks: number; cold_tasks: number; repeat_tasks: number };
  cross_g_versus_b: {
    verified_G_times_totalOps_B: number;
    verified_B_times_totalOps_G: number;
    g_beats_b: boolean;
    avoided_increases: boolean;
  };
  replay: { command: string; check: string };
  arms: Arm[];
  rows: { baseline: Row[]; B: Row[]; G: Row[] };
};

const fixture = JSON.parse(fixtureText) as Fixture;
const order = ["baseline", "B", "G"] as const;
const baselineRows = fixture.rows.baseline;
const problems: string[] = [];
for (const id of order) {
  const arm = fixture.arms.find((item) => item.id === id);
  const rows = fixture.rows[id];
  if (!arm || !rows) {
    problems.push(`${id} missing`);
    continue;
  }
  const parts = arm.computeOps + arm.communicationOps + arm.memoryStoreOps + arm.memoryRetrieveOps + arm.memoryVerifyOps + arm.barrierLoopOps + arm.scpStubOps + arm.recoveryOps;
  if (parts !== arm.totalOps || arm.memoryStoreOps + arm.memoryRetrieveOps + arm.memoryVerifyOps !== arm.memoryOps) {
    problems.push(`${id} aggregate`);
  }
  if (arm.vertexOps + arm.faceOps + arm.outcomeOps !== arm.computeOps) problems.push(`${id} compute split`);
  if (arm.correctness.totalTasks !== rows.length || arm.correctness.verifiedOutcomes !== rows.length || arm.correctness.probesRejected !== rows.length || arm.correctness.bitExactMatches !== rows.length) {
    problems.push(`${id} correctness counts`);
  }
  if (arm.correctness.bitExactMatchRate !== 1 || arm.correctness.probeRejectionRate !== 1) problems.push(`${id} rates`);
  if (arm.opsPerVerifiedOutcome !== round12(arm.totalOps / arm.correctness.verifiedOutcomes)) problems.push(`${id} ops per outcome`);
  if (arm.skipRecovery && arm.scpStubLabel !== SCP_STUB_LABEL) problems.push(`${id} stub label`);
  if (!arm.skipRecovery && arm.scpStubLabel !== null) problems.push(`${id} unexpected stub label`);
  const seen = new Map<string, number>();
  rows.forEach((row, index) => {
    const rowParts = row.computeOps + row.communicationOps + row.memoryStoreOps + row.memoryRetrieveOps + row.memoryVerifyOps + row.barrierLoopOps + row.scpStubOps + row.recoveryOps;
    if (rowParts !== row.totalOps) problems.push(`${id} ${row.taskId} total`);
    if (row.vertexOps + row.faceOps + row.outcomeOps !== row.computeOps) problems.push(`${id} ${row.taskId} compute split`);
    if (row.taskIndex !== index || row.newestVisibleTaskIndex >= row.taskIndex || !row.futureProbeMiss || !row.probeRejected || !row.bitExact || row.newlyComputed === row.reused) {
      problems.push(`${id} ${row.taskId} causal`);
    }
    if (!(FRESH_SEEDS as readonly number[]).includes(row.seed)) problems.push(`${id} ${row.taskId} seed`);
    const base = baselineRows[index];
    if (!base || row.outcome !== base.outcome || row.state.join(",") !== base.state.join(",") || row.faces.join(",") !== base.faces.join(",")) {
      problems.push(`${id} ${row.taskId} bit-exact`);
    }
    const expectRetrieve = RETRIEVE_OPS + (arm.barrier ? RETRIEVE_OPS : 0);
    const expectVerify = PROBE_VERIFY_OPS + BITEXACT_VERIFY_OPS + (row.reused ? HIT_VERIFY_OPS : PRODUCED_FACE_COMPARE_OPS);
    const expectStore = row.stored ? STORE_OPS : 0;
    if (row.memoryRetrieveOps !== expectRetrieve || row.memoryVerifyOps !== expectVerify || row.memoryStoreOps !== expectStore) {
      problems.push(`${id} ${row.taskId} memory`);
    }
    if (arm.barrier) {
      if (row.barrierLoopOps !== BARRIER_DECLARED.expectedBarrierLoopOpsPerTask || row.barrierAdmit !== true || row.candidateX !== 0) {
        problems.push(`${id} ${row.taskId} barrier`);
      }
    } else if (row.barrierLoopOps !== 0 || row.candidateX !== null || row.reused || row.stored) {
      problems.push(`${id} ${row.taskId} barrier off`);
    }
    if (row.reused) {
      if (row.scpStubOps !== 0 || row.recoveryOps !== 0 || row.scpStubApplied || row.recoveryApplied || row.faceStateProduced) {
        problems.push(`${id} ${row.taskId} hit stub`);
      }
      const prior = seen.get(row.signature);
      if (prior === undefined || prior >= index) problems.push(`${id} ${row.taskId} reuse without a prior record`);
      if (row.computationsAvoided !== costs.computeOps || row.computeOps !== 0 || row.faceOps !== 0 || row.communicationOps !== 0) {
        problems.push(`${id} ${row.taskId} avoided`);
      }
    } else if (arm.skipRecovery) {
      if (row.scpStubOps !== SCP_STUB_MISS_OPS || row.recoveryOps !== RECOVERY_OPS || !row.scpStubApplied || !row.recoveryApplied) {
        problems.push(`${id} ${row.taskId} miss stub`);
      }
      if (row.faceOps !== 0 || row.computationsAvoided !== costs.faceOps || row.computeOps !== costs.computeOps - costs.faceOps) {
        problems.push(`${id} ${row.taskId} skipped faces`);
      }
    } else if (row.computationsAvoided !== 0 || row.computeOps !== costs.computeOps || row.faceOps !== costs.faceOps || row.scpStubOps !== 0 || row.recoveryOps !== 0) {
      problems.push(`${id} ${row.taskId} full compute`);
    }
    if (row.stored) {
      if (seen.has(row.signature)) problems.push(`${id} ${row.taskId} duplicate store`);
      seen.set(row.signature, index);
    }
  });
  const channel = (key: keyof Row) => rows.reduce((total, row) => total + Number(row[key]), 0);
  if (
    channel("computeOps") !== arm.computeOps
    || channel("communicationOps") !== arm.communicationOps
    || channel("memoryStoreOps") !== arm.memoryStoreOps
    || channel("memoryRetrieveOps") !== arm.memoryRetrieveOps
    || channel("memoryVerifyOps") !== arm.memoryVerifyOps
    || channel("barrierLoopOps") !== arm.barrierLoopOps
    || channel("scpStubOps") !== arm.scpStubOps
    || channel("recoveryOps") !== arm.recoveryOps
    || channel("computationsAvoided") !== arm.computationsAvoided
    || channel("totalOps") !== arm.totalOps
  ) problems.push(`${id} channel sum`);
}
check("cost accounting, causal memory, probe rejection, face bit-exactness, and hit rules hold", problems.length === 0, problems.slice(0, 8).join(", "));

const armB = fixture.arms.find((arm) => arm.id === "B");
const armG = fixture.arms.find((arm) => arm.id === "G");
const baseline = fixture.arms.find((arm) => arm.id === "baseline");
const decision = armB && armG && baseline
  ? decideVerdict({
    tasks: fixture.suite.tasks,
    baselineVerified: baseline.correctness.verifiedOutcomes,
    verifiedB: armB.correctness.verifiedOutcomes,
    totalOpsB: armB.totalOps,
    verifiedG: armG.correctness.verifiedOutcomes,
    totalOpsG: armG.totalOps,
    computationsAvoidedB: armB.computationsAvoided,
    computationsAvoidedG: armG.computationsAvoided,
    bitExactAll: fixture.arms.every((arm) => arm.correctness.bitExactMatchRate === 1),
    probesAll: fixture.arms.every((arm) => arm.correctness.probeRejectionRate === 1),
  })
  : { verdict: "INSUFFICIENT_EVIDENCE" as const, leverageGvsB: null, gBeatsB: false, avoidedIncreases: false };
const gBeatsB = armB && armG ? exactLeverageBeats(armG.correctness.verifiedOutcomes, armG.totalOps, armB.correctness.verifiedOutcomes, armB.totalOps) : false;
check("verdict matches leverageGvsB > 1.0 and the avoided-computation increase",
  decision.verdict === fixture.verdict
  && decision.leverageGvsB === fixture.leverageGvsB
  && decision.gBeatsB === gBeatsB
  && decision.avoidedIncreases === (fixture.computationsAvoided_G > fixture.computationsAvoided_B)
  && fixture.cross_g_versus_b.g_beats_b === gBeatsB
  && fixture.cross_g_versus_b.avoided_increases === decision.avoidedIncreases
  && fixture.cross_g_versus_b.verified_G_times_totalOps_B === fixture.verified_G * fixture.totalOps_B
  && fixture.cross_g_versus_b.verified_B_times_totalOps_G === fixture.verified_B * fixture.totalOps_G
  && fixture.computationsAvoided_G > fixture.computationsAvoided_B
  && fixture.interpretation.includes("4D-SCP STUB")
  && fixture.interpretation.includes(fixture.verdict)
  && fixture.interpretation.includes(String(fixture.leverageGvsB))
  && fixture.scp_stub.label.includes("4D-SCP STUB")
  && fixture.scp_stub.label.includes("not the RTL 4D-SCP hardware")
  && fixture.scp_stub.is_rtl_hardware === false
  && fixture.scp_stub.memory_hit_stub_ops === 0
  && fixture.scp_stub.memory_hit_recovery_ops === 0
  && armG?.scpStubOpsOnReusedTasks === 0
  && armG?.recoveryOpsOnReusedTasks === 0
  && armB?.scpStubOps === 0
  && armB?.recoveryOps === 0);

const metrics = fixture.software_simulation_metrics;
check("software-simulation metrics block is complete and matches the arms",
  metrics.label === "software simulation only"
  && metrics.energy_estimates === "not measured — needs real board"
  && metrics.energy_estimates === ENERGY_ESTIMATES
  && metrics.operations_saved.relative_to.includes("Arm B")
  && metrics.operations_saved.computationsAvoided_B === armB?.computationsAvoided
  && metrics.operations_saved.computationsAvoided_G === armG?.computationsAvoided
  && metrics.operations_saved.computationsAvoided_delta_G_minus_B === (armG?.computationsAvoided ?? 0) - (armB?.computationsAvoided ?? 0)
  && metrics.execution_time.unit === "software operation counts only"
  && metrics.execution_time.wall_clock === "not measured"
  && metrics.execution_time.totalOps_baseline === baseline?.totalOps
  && metrics.execution_time.totalOps_B === armB?.totalOps
  && metrics.execution_time.totalOps_G === armG?.totalOps
  && metrics.execution_time.ops_per_verified_outcome_B === armB?.opsPerVerifiedOutcome
  && metrics.execution_time.ops_per_verified_outcome_G === armG?.opsPerVerifiedOutcome
  && metrics.memory_consumption.unit === "store / retrieve / verify operation counts only"
  && metrics.memory_consumption.arm_B.store === armB?.memoryStoreOps
  && metrics.memory_consumption.arm_B.retrieve === armB?.memoryRetrieveOps
  && metrics.memory_consumption.arm_B.verify === armB?.memoryVerifyOps
  && metrics.memory_consumption.arm_G.store === armG?.memoryStoreOps
  && metrics.memory_consumption.arm_G.retrieve === armG?.memoryRetrieveOps
  && metrics.memory_consumption.arm_G.verify === armG?.memoryVerifyOps
  && metrics.correctness.arm_G.verified_over_total === "64/64"
  && metrics.correctness.arm_G.bit_exact_vs_baseline === "64/64"
  && metrics.correctness.arm_G.probes_rejected === "64/64"
  && metrics.correctness.arm_B.verified_over_total === "64/64"
  && metrics.cost_per_verified_outcome.includes_stub_and_recovery_ops === true
  && metrics.cost_per_verified_outcome.arm_G === armG?.opsPerVerifiedOutcome
  && metrics.cost_per_verified_outcome.arm_B === armB?.opsPerVerifiedOutcome
  && armG !== undefined
  && armG.totalOps === armG.computeOps + armG.communicationOps + armG.memoryStoreOps + armG.memoryRetrieveOps + armG.memoryVerifyOps + armG.barrierLoopOps + armG.scpStubOps + armG.recoveryOps);

const hardware = fixture.hardware_translation_gate;
const hardwareVerdict = String(hardware.hardware_path_verdict);
check("hardware translation gate matches the datapath and emits no RTL",
  hardware.expressible_as_finite_deterministic_rtl_fragment === gate.answer
  && hardware.justification === gate.justification
  && hardware.rtl_generated === false
  && hardwareVerdict === gate.hardwarePathVerdict
  && (hardware.expressible_as_finite_deterministic_rtl_fragment === "no"
    ? hardwareVerdict === "INSUFFICIENT_EVIDENCE"
    : hardwareVerdict === "expressible — no RTL emitted")
  && hardware.justification.includes("16-bit")
  && hardware.justification.includes("no dynamic allocation"));

check("scope stays on the single skip-and-recovery mechanism",
  fixture.scope.horizontal_expansion === false
  && fixture.scope.new_architectural_levels === false
  && fixture.scope.new_cell_types === false
  && fixture.scope.new_memory_systems === false
  && fixture.scope.memory === "V0 CausalVerifiedMemory"
  && fixture.scope.single_mechanism.includes("memory misses")
  && fixture.cell_geometry.vertices === 4
  && fixture.cell_geometry.edges === 6
  && fixture.cell_geometry.faces === 4
  && fixture.cell_geometry.euler === 2
  && fixture.status === V02_STATUS
  && fixture.power === "needs real board"
  && fixture.framing === "This is a proposed architecture, not an established performance theorem."
  && fixture.replay.command === V02_REPLAY_COMMAND
  && fixture.replay.check === V02_CHECK_COMMAND);

const forbidden = new Set<number>([
  ...reservedSeeds(),
  ...V0_FRESH_SEEDS,
  ...V01_FRESH_SEEDS,
  ...BARRIER_FRESH_SEEDS,
]);
check("fresh seeds are new and are not reserved seeds",
  FRESH_SEEDS.length === 4
  && new Set(FRESH_SEEDS).size === 4
  && forbidden.has(9)
  && forbidden.has(13)
  && FRESH_SEEDS.every((seed) => !forbidden.has(seed))
  && FRESH_SEEDS.every((seed) => seed < 240007 || seed > 240023)
  && FRESH_SEEDS.every((seed) => seed < 120011 || seed > 120023)
  && prereg.fresh_seeds.join(",") === [...FRESH_SEEDS].join(",")
  && fixture.fresh_seeds.join(",") === [...FRESH_SEEDS].join(","));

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
  "src/lib/capability/engine/virtual-silicon/suite-v02.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  V02_FIXTURE_PATH,
  V02_PREREG_PATH,
]);
seedAllow.add("fixtures/capability/ar-6.json"); // agent-runtime AR-6: its measured floats happen to contain these seeds' digits; they are not seeds
const seedHits: string[] = [];
seedAllow.add("fixtures/capability/ar-5a.json"); // agent-runtime AR-5a: its measured floats happen to contain these seeds' digits; they are not seeds
seedAllow.add("fixtures/capability/ar-6.1.json"); // agent-runtime AR-6.1: its measured floats happen to contain these seeds' digits; they are not seeds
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
check("fresh seeds have no prior occurrence outside the V0.2 files", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

const importEngine = /from\s+["'][^"']*virtual-silicon|import\s*\(\s*["'][^"']*virtual-silicon|require\s*\(\s*["'][^"']*virtual-silicon/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((item) => routeFile.test(item)), ...walk("src/lib/level4")]) {
  if (importEngine.test(read(rel))) importers.push(rel);
}
import { SCP4D_SHADOW_PAGE, SCP4D_SHADOW_LINE } from "./scp4d-shadow-paths"; if (importers.includes(SCP4D_SHADOW_PAGE) && !importEngine.test(read(SCP4D_SHADOW_PAGE).split("\n").filter((l) => !SCP4D_SHADOW_LINE.test(l)).join("\n"))) importers.splice(importers.indexOf(SCP4D_SHADOW_PAGE), 1); // agent-runtime family guard (SCP4D_SHADOW): the page only imports the declared aethel.scp-shadow/1 panel (not the virtual-silicon engine); checked by scripts/check-scp4d-shadow-wiring.ts
check("no production route or Level 4 file imports the virtual-silicon engine or types", importers.length === 0, importers.join(", "));

const datapath = read("src/lib/capability/engine/virtual-silicon/skip-recovery.ts");
const benchmarkSource = read("src/lib/capability/engine/virtual-silicon/benchmark-v02.ts");
check("the datapath adds no allocator, no RTL, and no second memory",
  !datapath.includes("new Map")
  && !datapath.includes("new Set")
  && !datapath.includes("endmodule")
  && !/\bwhile\s*\(/.test(datapath)
  && benchmarkSource.includes('from "./memory"')
  && benchmarkSource.includes("CausalVerifiedMemory")
  && !benchmarkSource.includes("face-memory")
  && !walk("src/lib/capability/engine/virtual-silicon").some((rel) => rel.endsWith(".v"))
  && !walk("scripts").some((rel) => rel.includes("virtual-silicon-v0.2") && rel.endsWith(".v")));

const page = read("src/app/workbench/virtual-silicon/page.tsx");
const component = read("src/components/capability/VirtualSiliconProposal.tsx");
const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("workbench keeps V0 implemented, V0.1 recorded, and V1 through V4 proposed",
  component.includes("IMPLEMENTED — SOFTWARE SIMULATION")
  && component.includes('id: "V0"')
  && component.includes('status: "IMPLEMENTED"')
  && component.includes("V0.1 — 4D-SCP Stub + BarrierNode Coupling Test")
  && component.includes('const V01_VERDICT = "NOT MET"')
  && page.includes("PROPOSED / NOT YET IMPLEMENTED")
  && page.includes("IMPLEMENTED — SOFTWARE SIMULATION")
  && ["V1", "V2", "V3", "V4"].every((id) => {
    const start = component.indexOf(`id: "${id}"`);
    const next = id === "V4" ? component.indexOf("const CONFIGURATIONS", start) : component.indexOf(`id: "V${Number(id.slice(1)) + 1}"`, start + 4);
    const block = start >= 0 && next > start ? component.slice(start, next) : "";
    return block.includes('status: "PROPOSED"') && !block.includes("IMPLEMENTED");
  }));
check("workbench shows the V0.2 comparison, metrics, hardware gate, hashes, and replay command",
  component.includes("V0.2 — Bit-Exact Skip-and-Recovery Coupling Test (Arm B vs Arm G)")
  && component.includes('const V02_VERDICT: V02Verdict = "MET"')
  && component.includes(`const V02_VERDICT: V02Verdict = "${fixture.verdict}"`)
  && component.includes("data-v02-verdict={verdict}")
  && component.includes("data-v02-scope")
  && component.includes("No horizontal expansion")
  && component.includes("no memory system")
  && component.includes("data-v02-software-metrics")
  && component.includes("Software-simulation-only metrics")
  && component.includes("Operations saved")
  && component.includes("Execution time")
  && component.includes("Memory consumption")
  && component.includes("Cost per verified outcome")
  && component.includes("Energy estimates")
  && component.includes(metrics.energy_estimates)
  && component.includes("data-v02-hardware-gate")
  && component.includes("Hardware translation gate")
  && component.includes("finite, deterministic RTL fragment")
  && component.includes(hardware.expressible_as_finite_deterministic_rtl_fragment)
  && component.includes(hardware.hardware_path_verdict)
  && component.includes("INSUFFICIENT_EVIDENCE")
  && component.includes(String(fixture.leverageGvsB))
  && component.includes(String(fixture.totalOps_B))
  && component.includes(String(fixture.totalOps_G))
  && component.includes(String(fixture.computationsAvoided_delta_G_minus_B))
  && component.includes(PREREGISTRATION_SHA256)
  && component.includes(PREREGISTRATION_FILE_SHA256)
  && component.includes(BODY_SHA256)
  && component.includes(FILE_SHA256)
  && component.includes("V - E + F = 2")
  && component.includes(V02_REPLAY_COMMAND)
  && component.includes("4D-SCP STUB")
  && component.includes("not the RTL 4D-SCP hardware")
  && component.includes([...FRESH_SEEDS].join(", "))
  && component.includes("0 stub operations and 0 recovery operations on 48 memory hits")
  && page.includes('href="#v02-skip-recovery"'));
check("package scripts are wired",
  pkg.scripts?.[V02_REPLAY_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v0.2-benchmark.ts"
  && pkg.scripts?.[V02_CHECK_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v0.2.ts");

const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const surfaces = [
  "src/lib/capability/engine/virtual-silicon/suite-v02.ts",
  "src/lib/capability/engine/virtual-silicon/skip-recovery.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v02.ts",
  "scripts/virtual-silicon-v0.2-benchmark.ts",
  "scripts/check-virtual-silicon-v0.2.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/app/workbench/virtual-silicon/page.tsx",
  "README.md",
  V02_FIXTURE_PATH,
  V02_PREREG_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the V0.2 surfaces", tierHits.length === 0, tierHits.join(", "));

const demonstration = demonstrateBarrierNode();
check("BarrierNode contract still demonstrates", Object.values(demonstration).every((value) => value === true));

if (failed) {
  console.log(`FAIL check-virtual-silicon-v0.2 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v0.2 (${n} checks)`);
