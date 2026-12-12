/**
 * TEST ONLY. Virtual Silicon V0.1 is a software coupling test.
 * It checks the sealed pre-registration, bit-exact replay, causal memory,
 * probe rejection, Arm F stub placement, cost accounting, the honest verdict,
 * the 4D-SCP stub label, and the workbench wording.
 * Run: npm run check:virtual-silicon-v0.1
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { FRESH_SEEDS as BARRIER_FRESH_SEEDS, reservedSeeds } from "../src/lib/capability/engine/barrier-node-suite";
import { BARRIER_DECLARED, demonstrateBarrierNode } from "../src/lib/capability/engine/barrier-node";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { assertTetrahedralGeometry, declaredCellCosts, eulerCharacteristic } from "../src/lib/capability/engine/virtual-silicon/cell";
import {
  BITEXACT_VERIFY_OPS,
  HIT_VERIFY_OPS,
  PROBE_VERIFY_OPS,
  RETRIEVE_OPS,
  STORE_OPS,
} from "../src/lib/capability/engine/virtual-silicon/memory";
import { SCP_STUB_LABEL, SCP_STUB_OPS, scpStubRoundTrip } from "../src/lib/capability/engine/virtual-silicon/scp-stub";
import { FRESH_SEEDS as V0_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite";
import { FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v01";
import {
  LEVERAGE_F_VS_B,
  LEVERAGE_F_VS_D,
  SUCCESS_CONDITION,
  TOTAL_OPS_RULE,
  V01_CHECK_COMMAND,
  V01_FIXTURE_PATH,
  V01_PREREG_PATH,
  V01_REPLAY_COMMAND,
  V01_STATUS,
  VERDICT_RULE,
  buildVirtualSiliconV01Fixture,
  decideVerdict,
  exactLeverageBeats,
  preregistrationBody,
  round12,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v01";

const BODY_SHA256 = "b040838e160454196475f93856e577286470b9444c7985dffa0c9dc1311b33a9";
const FILE_SHA256 = "7bf570f4b885d851b1bdfff89e6dc89350b8d5f38501c54c36e7d1c3678b6e4c";
const PREREGISTRATION_SHA256 = "6c0a99285ca21ac01aff1e2ff4476ce8c6d3ceddaf8ebb18fb554e1f1d4447b2";
const PREREGISTRATION_FILE_SHA256 = "18720498ba0cbb740f25a660caece7738a42e32f044f925ec4ef838ddc736c04";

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
check("tetrahedral geometry matches V0", costs.edgeMessages === 6 && eulerCharacteristic() === 2 && costs.computeOps === 229);

const stub = scpStubRoundTrip([3, 9, 9, 1]);
check("4D-SCP stub is labeled and bit-exact",
  stub.label === SCP_STUB_LABEL
  && stub.label.includes("4D-SCP STUB")
  && stub.label.includes("not the RTL 4D-SCP hardware")
  && stub.isRtlHardware === false
  && stub.wiredToProduction === false
  && stub.compressionBytesClaimed === false
  && stub.ops === SCP_STUB_OPS
  && stub.decoded.join(",") === "3,9,9,1");

const built = buildVirtualSiliconV01Fixture();
const again = buildVirtualSiliconV01Fixture();
const fixtureText = read(V01_FIXTURE_PATH);
const preregText = read(V01_PREREG_PATH);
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
  cost_rules: { total_ops: string; leverage_f_vs_b: string; leverage_f_vs_d: string; success_condition: string; verdict_rule: string; coupling: string };
  arms: Array<{ id: string; scpStub: string }>;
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
  && !("leverageFvsB" in prereg)
  && !("verdict" in prereg)
  && prereg.tasks.every((task) => task.outcome === undefined)
  && prereg.cost_rules.total_ops === TOTAL_OPS_RULE
  && prereg.cost_rules.leverage_f_vs_b === LEVERAGE_F_VS_B
  && prereg.cost_rules.leverage_f_vs_d === LEVERAGE_F_VS_D
  && prereg.cost_rules.success_condition === SUCCESS_CONDITION
  && prereg.cost_rules.verdict_rule === VERDICT_RULE
  && prereg.cost_rules.coupling.includes("never calls it when the state is reused")
  && prereg.scp_stub.label === SCP_STUB_LABEL
  && prereg.scp_stub.is_rtl_hardware === false
  && prereg.geometry.vertices === 4
  && prereg.geometry.edges === 6
  && prereg.geometry.faces === 4
  && prereg.geometry.euler === 2
  && prereg.arms.map((arm) => `${arm.id}:${arm.scpStub}`).join(",") === "baseline:off,B:off,D:every-task,F:newly-computed-only");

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
  computeOps: number;
  edgeMessages: number;
  communicationOps: number;
  memoryStoreOps: number;
  memoryRetrieveOps: number;
  memoryVerifyOps: number;
  barrierLoopOps: number;
  scpStubOps: number;
  scpStubApplied: boolean;
  computationsAvoided: number;
  totalOps: number;
  candidateX: number | null;
  barrierAdmit: boolean;
};

type Arm = {
  id: "baseline" | "B" | "D" | "F";
  arm: string;
  label: string;
  barrier: boolean;
  scpStub: "off" | "every-task" | "newly-computed-only";
  scpStubLabel: string | null;
  totalOps: number;
  computeOps: number;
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
  reused: number;
  newlyComputed: number;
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
  performance_theorem: boolean;
  framing: string;
  acquisition_gate: { status: string; met: number; of: number; line: string };
  preregistrationHash: string;
  preregistration_file_sha256: string;
  fixture_sha256: string;
  fresh_seeds: number[];
  cell_geometry: { vertices: number; edges: number; faces: number; euler: number };
  leverage_formula: string;
  leverage_f_vs_d_formula: string;
  success_condition: string;
  verdict_rule: string;
  total_ops_rule: string;
  verified_B: number;
  totalOps_B: number;
  verified_D: number;
  totalOps_D: number;
  verified_F: number;
  totalOps_F: number;
  leverageFvsB: number;
  leverageFvsD: number;
  verdict: "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
  interpretation: string;
  cross_f_versus_b: { verified_F_times_totalOps_B: number; verified_B_times_totalOps_F: number; f_beats_b: boolean };
  cross_f_versus_d: { verified_F_times_totalOps_D: number; verified_D_times_totalOps_F: number; f_beats_d: boolean };
  scp_stub: { label: string; is_rtl_hardware: boolean; wired_to_production: boolean; compression_bytes_claimed: boolean; ops_per_application: number; arm_f: string };
  suite: { tasks: number; cold_tasks: number; repeat_tasks: number };
  arms: Arm[];
  rows: Record<Arm["id"], Row[]>;
  replay: { command: string; check: string };
  barrier_contract_demonstration: Record<string, boolean>;
};

check("fixture status is the recorded software coupling test", fixture.status === V01_STATUS);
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
  && fixture.scp_is_rtl_hardware === false
  && fixture.performance_theorem === false
  && fixture.framing === "This is a proposed architecture, not an established performance theorem.");
check("fixture records the sealed hashes, geometry, seeds, and replay command",
  fixture.preregistrationHash === PREREGISTRATION_SHA256
  && fixture.preregistration_file_sha256 === PREREGISTRATION_FILE_SHA256
  && fixture.fixture_sha256 === BODY_SHA256
  && fixture.cell_geometry.vertices === 4
  && fixture.cell_geometry.edges === 6
  && fixture.cell_geometry.faces === 4
  && fixture.cell_geometry.euler === 2
  && fixture.fresh_seeds.join(",") === [...FRESH_SEEDS].join(",")
  && fixture.replay.command === V01_REPLAY_COMMAND
  && fixture.replay.check === V01_CHECK_COMMAND
  && fixture.leverage_formula === LEVERAGE_F_VS_B
  && fixture.leverage_f_vs_d_formula === LEVERAGE_F_VS_D
  && fixture.success_condition === SUCCESS_CONDITION
  && fixture.total_ops_rule === TOTAL_OPS_RULE
  && fixture.scp_stub.label === SCP_STUB_LABEL
  && fixture.scp_stub.label.includes("4D-SCP STUB")
  && fixture.scp_stub.ops_per_application === SCP_STUB_OPS
  && fixture.scp_stub.compression_bytes_claimed === false
  && fixture.scp_stub.arm_f === "applied only on newly computed tasks"
  && fixture.suite.tasks === 64
  && fixture.suite.cold_tasks === 16
  && fixture.suite.repeat_tasks === 48);

const demonstration = demonstrateBarrierNode();
check("BarrierNode v1 contract demonstration still holds",
  Object.values(demonstration).every((value) => value === true)
  && Object.values(fixture.barrier_contract_demonstration).every((value) => value === true)
  && BARRIER_DECLARED.expectedBarrierLoopOpsPerTask === 46);

const order = ["baseline", "B", "D", "F"] as const;
check("baseline and arms B, D, and F are present in order", fixture.arms.map((arm) => arm.id).join(",") === order.join(","));

const baselineRows = fixture.rows.baseline;
const problems: string[] = [];
for (const id of order) {
  const arm = fixture.arms.find((item) => item.id === id);
  const rows = fixture.rows[id];
  if (!arm || !rows) {
    problems.push(`${id} missing`);
    continue;
  }
  const parts = arm.computeOps + arm.communicationOps + arm.memoryStoreOps + arm.memoryRetrieveOps + arm.memoryVerifyOps + arm.barrierLoopOps + arm.scpStubOps;
  if (parts !== arm.totalOps || arm.memoryStoreOps + arm.memoryRetrieveOps + arm.memoryVerifyOps !== arm.memoryOps) {
    problems.push(`${id} aggregate`);
  }
  if (arm.communicationOverhead.edgeMessages !== arm.edgeMessages || arm.communicationOverhead.communicationOps !== arm.communicationOps) {
    problems.push(`${id} communication`);
  }
  if (arm.correctness.totalTasks !== rows.length || arm.correctness.verifiedOutcomes !== rows.length || arm.correctness.probesRejected !== rows.length || arm.correctness.bitExactMatches !== rows.length) {
    problems.push(`${id} correctness counts`);
  }
  if (arm.correctness.bitExactMatchRate !== 1 || arm.correctness.probeRejectionRate !== 1) problems.push(`${id} rates`);
  if (arm.opsPerVerifiedOutcome !== round12(arm.totalOps / arm.correctness.verifiedOutcomes)) problems.push(`${id} ops per outcome`);
  if (arm.scpStub !== "off" && arm.scpStubLabel !== SCP_STUB_LABEL) problems.push(`${id} stub label`);
  if (arm.scpStub === "off" && arm.scpStubLabel !== null) problems.push(`${id} unexpected stub label`);
  const seen = new Map<string, number>();
  rows.forEach((row, index) => {
    const rowParts = row.computeOps + row.communicationOps + row.memoryStoreOps + row.memoryRetrieveOps + row.memoryVerifyOps + row.barrierLoopOps + row.scpStubOps;
    if (rowParts !== row.totalOps) problems.push(`${id} ${row.taskId} total`);
    if (row.taskIndex !== index || row.newestVisibleTaskIndex >= row.taskIndex || !row.futureProbeMiss || !row.probeRejected || !row.bitExact || row.newlyComputed === row.reused) {
      problems.push(`${id} ${row.taskId} causal`);
    }
    if (!(FRESH_SEEDS as readonly number[]).includes(row.seed)) problems.push(`${id} ${row.taskId} seed`);
    const base = baselineRows[index];
    if (!base || row.outcome !== base.outcome || row.state.join(",") !== base.state.join(",")) problems.push(`${id} ${row.taskId} bit-exact`);
    const expectRetrieve = RETRIEVE_OPS + (arm.barrier ? RETRIEVE_OPS : 0);
    const expectVerify = PROBE_VERIFY_OPS + BITEXACT_VERIFY_OPS + (row.reused ? HIT_VERIFY_OPS : 0);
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
    const expectStub = arm.scpStub === "every-task" || (arm.scpStub === "newly-computed-only" && !row.reused);
    if (row.scpStubApplied !== expectStub || row.scpStubOps !== (expectStub ? SCP_STUB_OPS : 0)) {
      problems.push(`${id} ${row.taskId} stub ops`);
    }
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
    } else if (arm.barrier && seen.has(row.signature) && !row.reused) {
      problems.push(`${id} ${row.taskId} ignored a stored record`);
    }
  });
  if (arm.reused !== rows.filter((row) => row.reused).length || arm.stored !== rows.filter((row) => row.stored).length || arm.newlyComputed !== rows.filter((row) => row.newlyComputed).length) {
    problems.push(`${id} reuse totals`);
  }
  const channel = (key: keyof Row) => rows.reduce((total, row) => total + Number(row[key]), 0);
  if (
    channel("computeOps") !== arm.computeOps
    || channel("communicationOps") !== arm.communicationOps
    || channel("edgeMessages") !== arm.edgeMessages
    || channel("memoryStoreOps") !== arm.memoryStoreOps
    || channel("memoryRetrieveOps") !== arm.memoryRetrieveOps
    || channel("memoryVerifyOps") !== arm.memoryVerifyOps
    || channel("barrierLoopOps") !== arm.barrierLoopOps
    || channel("scpStubOps") !== arm.scpStubOps
    || channel("computationsAvoided") !== arm.computationsAvoided
    || channel("totalOps") !== arm.totalOps
  ) {
    problems.push(`${id} channel sum`);
  }
  const stubOnReused = rows.filter((row) => row.reused).reduce((total, row) => total + row.scpStubOps, 0);
  const stubOnComputed = rows.filter((row) => row.newlyComputed).reduce((total, row) => total + row.scpStubOps, 0);
  if (stubOnReused !== arm.scpStubOpsOnReusedTasks || stubOnComputed !== arm.scpStubOpsOnNewlyComputedTasks) {
    problems.push(`${id} stub split`);
  }
}
check("cost accounting, causal memory, probe rejection, and bit-exact matches hold for every arm", problems.length === 0, problems.slice(0, 8).join(", "));

const armB = fixture.arms.find((arm) => arm.id === "B");
const armD = fixture.arms.find((arm) => arm.id === "D");
const armF = fixture.arms.find((arm) => arm.id === "F");
const couplingProblems: string[] = [];
if (!armB || !armD || !armF) {
  couplingProblems.push("arm missing");
} else {
  fixture.rows.F.forEach((row, index) => {
    const otherB = fixture.rows.B[index];
    const otherD = fixture.rows.D[index];
    if (!otherB || !otherD) {
      couplingProblems.push(`row ${index} missing`);
      return;
    }
    if (row.reused !== otherB.reused || row.reused !== otherD.reused) couplingProblems.push(`${row.taskId} reuse split`);
    if (row.reused && (row.scpStubOps !== 0 || row.scpStubApplied)) couplingProblems.push(`${row.taskId} stub on hit`);
    if (!row.reused && (row.scpStubOps !== SCP_STUB_OPS || !row.scpStubApplied)) couplingProblems.push(`${row.taskId} stub missing on miss`);
    if (otherB.scpStubOps !== 0 || otherB.scpStubApplied) couplingProblems.push(`${row.taskId} arm B stub`);
    if (otherD.scpStubOps !== SCP_STUB_OPS || !otherD.scpStubApplied) couplingProblems.push(`${row.taskId} arm D stub`);
    const sameWork = row.computeOps === otherB.computeOps
      && row.communicationOps === otherB.communicationOps
      && row.edgeMessages === otherB.edgeMessages
      && row.memoryStoreOps === otherB.memoryStoreOps
      && row.memoryRetrieveOps === otherB.memoryRetrieveOps
      && row.memoryVerifyOps === otherB.memoryVerifyOps
      && row.barrierLoopOps === otherB.barrierLoopOps
      && row.computationsAvoided === otherB.computationsAvoided;
    if (!sameWork || row.totalOps !== otherB.totalOps + row.scpStubOps) couplingProblems.push(`${row.taskId} hidden op change`);
    if (otherD.totalOps !== otherB.totalOps + otherD.scpStubOps) couplingProblems.push(`${row.taskId} arm D accounting`);
  });
  if (armF.scpStubOpsOnReusedTasks !== 0 || armB.scpStubOps !== 0 || armD.scpStubOps !== fixture.suite.tasks * SCP_STUB_OPS) {
    couplingProblems.push("stub totals");
  }
  if (armF.totalOps !== armB.totalOps + armF.scpStubOps || armD.totalOps !== armB.totalOps + armD.scpStubOps) {
    couplingProblems.push("arm totals");
  }
}
check("Arm F applies the 4D-SCP stub only on newly computed tasks and saves no other counted operation versus Arm B", couplingProblems.length === 0, couplingProblems.slice(0, 8).join(", "));

const decision = armB && armD && armF
  ? decideVerdict({
    tasks: fixture.suite.tasks,
    baselineVerified: fixture.arms[0]?.correctness.verifiedOutcomes ?? 0,
    verifiedB: armB.correctness.verifiedOutcomes,
    totalOpsB: armB.totalOps,
    verifiedD: armD.correctness.verifiedOutcomes,
    totalOpsD: armD.totalOps,
    verifiedF: armF.correctness.verifiedOutcomes,
    totalOpsF: armF.totalOps,
    bitExactAll: fixture.arms.every((arm) => arm.correctness.bitExactMatchRate === 1),
    probesAll: fixture.arms.every((arm) => arm.correctness.probeRejectionRate === 1),
  })
  : { verdict: "INSUFFICIENT_EVIDENCE" as const, leverageFvsB: null, leverageFvsD: null, fBeatsB: false };
const fBeatsB = armB && armF ? exactLeverageBeats(armF.correctness.verifiedOutcomes, armF.totalOps, armB.correctness.verifiedOutcomes, armB.totalOps) : false;
const fBeatsD = armD && armF ? exactLeverageBeats(armF.correctness.verifiedOutcomes, armF.totalOps, armD.correctness.verifiedOutcomes, armD.totalOps) : false;
check("verdict matches leverageFvsB > 1.0 on the counted integers",
  decision.verdict === fixture.verdict
  && decision.leverageFvsB === fixture.leverageFvsB
  && decision.leverageFvsD === fixture.leverageFvsD
  && decision.fBeatsB === fBeatsB
  && fixture.cross_f_versus_b.f_beats_b === fBeatsB
  && fixture.cross_f_versus_d.f_beats_d === fBeatsD
  && fixture.cross_f_versus_b.verified_F_times_totalOps_B === fixture.verified_F * fixture.totalOps_B
  && fixture.cross_f_versus_b.verified_B_times_totalOps_F === fixture.verified_B * fixture.totalOps_F
  && fixture.verified_B === armB?.correctness.verifiedOutcomes
  && fixture.totalOps_B === armB?.totalOps
  && fixture.verified_D === armD?.correctness.verifiedOutcomes
  && fixture.totalOps_D === armD?.totalOps
  && fixture.verified_F === armF?.correctness.verifiedOutcomes
  && fixture.totalOps_F === armF?.totalOps
  && fixture.interpretation.includes("4D-SCP STUB")
  && fixture.interpretation.includes(fixture.verdict)
  && fixture.interpretation.includes(String(fixture.leverageFvsB))
  && fixture.interpretation.includes(String(fixture.leverageFvsD)));

const forbidden = new Set<number>([...reservedSeeds(), ...V0_FRESH_SEEDS, ...BARRIER_FRESH_SEEDS]);
check("fresh seeds are new and are not reserved seeds",
  FRESH_SEEDS.length === 4
  && new Set(FRESH_SEEDS).size === 4
  && forbidden.has(9)
  && forbidden.has(13)
  && [...V0_FRESH_SEEDS].every((seed) => forbidden.has(seed))
  && [...BARRIER_FRESH_SEEDS].every((seed) => forbidden.has(seed))
  && FRESH_SEEDS.every((seed) => !forbidden.has(seed))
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
  "src/lib/capability/engine/virtual-silicon/suite-v01.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  V01_FIXTURE_PATH,
  V01_PREREG_PATH,
  "fixtures/capability/ar-5.json", // agent-runtime AR-5: one measured wall time (a float) happens to contain a V0.1 seed's digits; it is not a seed
]);
seedAllow.add("fixtures/capability/ar-6-p1.json"); // agent-runtime AR-6: its measured floats happen to contain these seeds' digits; they are not seeds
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
check("fresh seeds have no prior occurrence outside the V0.1 files", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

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
check("workbench keeps V0 implemented and V1 through V4 proposed",
  component.includes("IMPLEMENTED — SOFTWARE SIMULATION")
  && component.includes('id: "V0"')
  && component.includes('status: "IMPLEMENTED"')
  && page.includes("PROPOSED / NOT YET IMPLEMENTED")
  && page.includes("IMPLEMENTED — SOFTWARE SIMULATION")
  && ["V1", "V2", "V3", "V4"].every((id) => {
    const start = component.indexOf(`id: "${id}"`);
    const next = id === "V4" ? component.indexOf("const CONFIGURATIONS", start) : component.indexOf(`id: "V${Number(id.slice(1)) + 1}"`, start + 4);
    const block = start >= 0 && next > start ? component.slice(start, next) : "";
    return block.includes('status: "PROPOSED"') && !block.includes("IMPLEMENTED");
  }));
check("workbench shows the V0.1 coupling comparison, verdict, hashes, and replay command",
  component.includes("V0.1 — 4D-SCP Stub + BarrierNode Coupling Test")
  && component.includes(`const V01_VERDICT = "${fixture.verdict}"`)
  && component.includes("data-v01-verdict={verdict}")
  && component.includes(fixture.verdict)
  && component.includes("MET, NOT MET, and INSUFFICIENT_EVIDENCE")
  && component.includes(String(fixture.leverageFvsB))
  && component.includes(String(fixture.leverageFvsD))
  && component.includes(String(fixture.totalOps_B))
  && component.includes(String(fixture.totalOps_D))
  && component.includes(String(fixture.totalOps_F))
  && component.includes(String(fixture.cross_f_versus_b.verified_F_times_totalOps_B))
  && component.includes(String(fixture.cross_f_versus_b.verified_B_times_totalOps_F))
  && component.includes(PREREGISTRATION_SHA256)
  && component.includes(PREREGISTRATION_FILE_SHA256)
  && component.includes(BODY_SHA256)
  && component.includes(FILE_SHA256)
  && component.includes("V - E + F = 2")
  && component.includes(V01_REPLAY_COMMAND)
  && component.includes("4D-SCP STUB")
  && component.includes("not the RTL 4D-SCP hardware")
  && component.includes([...FRESH_SEEDS].join(", "))
  && component.includes("0 stub operations on 48 reused tasks")
  && component.includes("304 stub operations")
  && page.includes('href="#v01-coupling-test"'));
check("package scripts are wired",
  pkg.scripts?.[V01_REPLAY_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v0.1-benchmark.ts"
  && pkg.scripts?.[V01_CHECK_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v0.1.ts");

const tierWord = /\bLayer\b/i;
const surfaces = [
  "src/lib/capability/engine/virtual-silicon/suite-v01.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v01.ts",
  "scripts/virtual-silicon-v0.1-benchmark.ts",
  "scripts/check-virtual-silicon-v0.1.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/app/workbench/virtual-silicon/page.tsx",
  "README.md",
  V01_FIXTURE_PATH,
  V01_PREREG_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the V0.1 surfaces", tierHits.length === 0, tierHits.join(", "));

if (failed) {
  console.log(`FAIL check-virtual-silicon-v0.1 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v0.1 (${n} checks)`);
