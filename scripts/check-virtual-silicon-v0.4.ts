/**
 * TEST ONLY. Virtual Silicon V0.4 multi-cell edge interaction.
 * Run: npm run check:virtual-silicon-v0.4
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
import { FRESH_SEEDS as SUPERLINEAR_FRESH_SEEDS } from "../src/lib/capability/engine/superlinear-leverage";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { FRESH_SEEDS as ADAPTIVE_V2_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v2";
import { FRESH_SEEDS as ADAPTIVE_V4_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/adaptive-v4-suite";
import { FRESH_SEEDS as REGIME_FRESH_SEEDS } from "../src/lib/capability/engine/tetrahedral/regime-suite";
import { FRESH_SEEDS as V0_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite";
import { FRESH_SEEDS as V01_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v01";
import { FRESH_SEEDS as V02_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v02";
import { FRESH_SEEDS as V03_FRESH_SEEDS } from "../src/lib/capability/engine/virtual-silicon/suite-v03";
import {
  FOUR_CELL,
  PAYLOAD_WIDTH,
  TWO_CELL,
  assertClusters,
  degreeOf,
  edgePayload,
  internalEdges,
} from "../src/lib/capability/engine/virtual-silicon/cluster-v04";
import {
  V04_CHECK_COMMAND,
  V04_FIXTURE_PATH,
  V04_PREREG_PATH,
  V04_REPLAY_COMMAND,
  buildVirtualSiliconV04Fixture,
  preregistrationBody,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v04";
import { SCP_STUB_LABEL } from "../src/lib/capability/engine/virtual-silicon/skip-recovery";
import { FRESH_SEEDS, buildVirtualSiliconV04Tasks } from "../src/lib/capability/engine/virtual-silicon/suite-v04";

const BODY_SHA256 = "ed0e18b59c4a836d3cbdd640cef3d4d31c64d60f80ddab5c38a412e0a51784c1";
const FILE_SHA256 = "bf6d8deb0fd24783ad0c7898e7c5fe0b004450cc1b26691d7a1740d6c6e66be5";
const PREREGISTRATION_SHA256 = "3611cdab209af8696fd2f710cdd2293172055b58898be45b3171970d4b9faafc";
const PREREGISTRATION_FILE_SHA256 = "74637047e0e0dbf990088afdf35f3ed461eb517a85b8c05da87fe137a4eefcc8";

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

const built = buildVirtualSiliconV04Fixture();
const again = buildVirtualSiliconV04Fixture();
const fixtureText = read(V04_FIXTURE_PATH);
const preregText = read(V04_PREREG_PATH);
check("replay is deterministic", built.text === again.text && built.hash === again.hash && built.preregHash === again.preregHash);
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
  all_to_all_rule: string;
  clusters: Array<{ id: string; all_to_all: boolean; shared_bus: boolean; bond_count: number; tasks: Array<{ outcome?: number }> }>;
};
const preregBody = JSON.parse(preregText) as Record<string, unknown>;
delete preregBody.preregistrationHash;
check("preregistration hash was sealed before measured results",
  sha256Text(stableJson(preregBody)) === PREREGISTRATION_SHA256
  && prereg.preregistrationHash === PREREGISTRATION_SHA256
  && stableJson(preregBody) === stableJson(preregistrationBody(buildVirtualSiliconV04Tasks()))
  && prereg.results_forbidden_in_this_file === true
  && !("totalOps" in prereg)
  && !("leverageGvsB" in prereg)
  && !("verdict" in prereg)
  && prereg.clusters.every((cluster) => cluster.tasks.every((task) => task.outcome === undefined)));

type Ops = {
  totalOps: number;
  opsPerVerifiedOutcome: number;
  verifiedOutcomes: number;
  verifiedRatio: string;
  computeOps: number;
  communicationOps: number;
  localCommunicationOps: number;
  exchangeSendOps: number;
  exchangeReceiveOps: number;
  memoryStoreOps: number;
  memoryRetrieveOps: number;
  memoryVerifyOps: number;
  barrierLoopOps: number;
  scpStubOps: number;
  recoveryOps: number;
  computationsAvoided: number;
  edgeMessages: number;
  interCellMessages: number;
  communicationShareOfTotalOps: number;
  bitExactMatches: number;
  faceMismatches: number;
  probesRejected: number;
  totalCells: number;
  faceOps: number;
  cell?: number;
};
type Arm = { id: string; aggregate: Ops; perCell: Ops[] };
type Cluster = {
  id: string;
  ran: boolean;
  verdict: string;
  tasks: number;
  leverageGvsB: number;
  g_beats_b: boolean;
  arms: Arm[];
};
const fixture = JSON.parse(fixtureText) as {
  verdict: string;
  failing_clusters: string[];
  insufficient_clusters: string[];
  power: string;
  preregistrationHash: string;
  physical_chip_claim: boolean;
  rtl_generated: boolean;
  fresh_seeds: number[];
  acquisition_gate: { line: string; met: number; of: number };
  scp_stub: { label: string; is_rtl_hardware: boolean };
  scope: { all_to_all: boolean; shared_bus: boolean; new_memory_systems: boolean; horizontal_expansion: boolean };
  clusters: Cluster[];
  rows: Record<string, { baseline: Row[]; B: Row[]; G: Row[] }>;
  replay: { command: string; check: string };
};
type Row = { bitExact: boolean; probeRejected: boolean; reused: boolean; scpStubOps: number; recoveryOps: number; faceOps: number; faceMismatch: boolean };

check("overall verdict follows the evaluated clusters",
  fixture.verdict === "MET"
  && fixture.failing_clusters.length === 0
  && fixture.insufficient_clusters.length === 0
  && fixture.clusters.length === 2
  && fixture.clusters.every((cluster) => cluster.ran && cluster.verdict === "MET" && cluster.g_beats_b)
  && fixture.preregistrationHash === PREREGISTRATION_SHA256
  && fixture.power === "needs real board"
  && fixture.physical_chip_claim === false
  && fixture.rtl_generated === false
  && fixture.acquisition_gate.line === "LOCKED, 0 of 5"
  && fixture.acquisition_gate.met === 0
  && fixture.acquisition_gate.of === 5
  && fixture.scp_stub.label === SCP_STUB_LABEL
  && fixture.scp_stub.is_rtl_hardware === false
  && fixture.scope.all_to_all === false
  && fixture.scope.shared_bus === false
  && fixture.scope.new_memory_systems === false
  && fixture.scope.horizontal_expansion === false
  && fixture.replay.command === V04_REPLAY_COMMAND
  && fixture.replay.check === V04_CHECK_COMMAND
  && fixture.fresh_seeds.join(",") === [...FRESH_SEEDS].join(","));

assertClusters();
check("two-cell bonds each of the six edges and adds no seventh channel",
  TWO_CELL.cells === 2
  && TWO_CELL.bonds.length === 6
  && TWO_CELL.bonds.every((bond, index) => bond.a === 0 && bond.b === 1 && bond.aEdge === index && bond.bEdge === index)
  && degreeOf(TWO_CELL, 0) === 6
  && degreeOf(TWO_CELL, 1) === 6
  && internalEdges(TWO_CELL, 0).length === 0
  && internalEdges(TWO_CELL, 1).length === 0);
check("four-cell bonds are the six tetrahedron edges and each cell keeps three edges internal",
  FOUR_CELL.cells === 4
  && FOUR_CELL.bonds.length === 6
  && FOUR_CELL.bonds.map((bond) => `${bond.a}-${bond.b}`).join(",") === "0-1,0-2,0-3,1-2,1-3,2-3"
  && [0, 1, 2, 3].every((cell) => degreeOf(FOUR_CELL, cell) === 3 && internalEdges(FOUR_CELL, cell).join(",") === "3,4,5"));
const edgeLocal = edgePayload([10, 20, 30, 40], 0);
check("payload is one edge residue and ignores vertices outside that edge",
  PAYLOAD_WIDTH === 1
  && edgeLocal === ((10 + 20) & 65535)
  && edgeLocal === edgePayload([10, 20, 99, 40], 0)
  && edgeLocal !== edgePayload([11, 20, 30, 40], 0));
check("preregistration records the same bond counts and rejects all-to-all",
  prereg.clusters[0]?.id === "two-cell"
  && prereg.clusters[0]?.bond_count === 6
  && prereg.clusters[1]?.id === "four-cell"
  && prereg.clusters[1]?.bond_count === 6
  && prereg.clusters.every((cluster) => cluster.all_to_all === false && cluster.shared_bus === false));

const clusterSource = read("src/lib/capability/engine/virtual-silicon/cluster-v04.ts");
const benchmarkSource = read("src/lib/capability/engine/virtual-silicon/benchmark-v04.ts");
check("exchange iterates the bond list and builds one memory per cell",
  clusterSource.includes("for (const bond of bonds)")
  && !clusterSource.includes("allToAll: true")
  && benchmarkSource.includes("Array.from({ length: cluster.cells }, () => new CausalVerifiedMemory())")
  && !benchmarkSource.includes("tetrahedral/cluster")
  && !benchmarkSource.includes("lib/level4")
  && !benchmarkSource.includes("hw/scp4d"));

let exactOk = true;
let accountedOk = true;
const component = read("src/components/capability/VirtualSiliconProposal.tsx");
for (const cluster of fixture.clusters) {
  const baseline = cluster.arms.find((arm) => arm.id === "baseline");
  const armB = cluster.arms.find((arm) => arm.id === "B");
  const armG = cluster.arms.find((arm) => arm.id === "G");
  if (!baseline || !armB || !armG) {
    exactOk = false;
    accountedOk = false;
    continue;
  }
  const beats = armG.aggregate.verifiedOutcomes * armB.aggregate.totalOps > armB.aggregate.verifiedOutcomes * armG.aggregate.totalOps;
  if (!beats || cluster.leverageGvsB <= 1 || !component.includes(`leverageGvsB: "${cluster.leverageGvsB}"`)) exactOk = false;
  for (const arm of [baseline, armB, armG]) {
    const parts = arm.aggregate.computeOps
      + arm.aggregate.communicationOps
      + arm.aggregate.memoryStoreOps
      + arm.aggregate.memoryRetrieveOps
      + arm.aggregate.memoryVerifyOps
      + arm.aggregate.barrierLoopOps
      + arm.aggregate.scpStubOps
      + arm.aggregate.recoveryOps;
    const commParts = arm.aggregate.localCommunicationOps + arm.aggregate.exchangeSendOps + arm.aggregate.exchangeReceiveOps;
    const cellSum = arm.perCell.reduce((total, cell) => total + cell.totalOps, 0);
    if (parts !== arm.aggregate.totalOps || commParts !== arm.aggregate.communicationOps || cellSum + arm.aggregate.barrierLoopOps !== arm.aggregate.totalOps) {
      accountedOk = false;
    }
    if (
      arm.aggregate.verifiedOutcomes !== cluster.tasks
      || arm.aggregate.bitExactMatches !== arm.aggregate.totalCells
      || arm.aggregate.probesRejected !== arm.aggregate.totalCells
      || arm.aggregate.faceMismatches !== 0
      || arm.aggregate.verifiedRatio !== `${cluster.tasks}/${cluster.tasks}`
    ) {
      exactOk = false;
    }
    const literals = [
      `totalOps: "${arm.aggregate.totalOps}"`,
      `per: "${arm.aggregate.opsPerVerifiedOutcome}"`,
      `edges: "${arm.aggregate.edgeMessages}"`,
      `inter: "${arm.aggregate.interCellMessages}"`,
      `comm: "${arm.aggregate.communicationOps}"`,
      `share: "${arm.aggregate.communicationShareOfTotalOps}"`,
      `avoided: "${arm.aggregate.computationsAvoided}"`,
      `stub: "${arm.aggregate.scpStubOps}"`,
      `recovery: "${arm.aggregate.recoveryOps}"`,
      `barrier: "${arm.aggregate.barrierLoopOps}"`,
    ];
    if (literals.some((literal) => !component.includes(literal))) exactOk = false;
    for (const cell of arm.perCell) {
      const cellLiterals = [
        `totalOps: "${cell.totalOps}"`,
        `per: "${cell.opsPerVerifiedOutcome}"`,
        `edges: "${cell.edgeMessages}"`,
        `inter: "${cell.interCellMessages}"`,
        `comm: "${cell.communicationOps}"`,
        `share: "${cell.communicationShareOfTotalOps}"`,
      ];
      const present = cellLiterals.every((literal) => component.includes(literal));
      const repeated = component.split(`totalOps: "${cell.totalOps}"`).length - 1 >= cluster.arms[0]!.perCell.length;
      if (!present || !repeated) exactOk = false;
    }
  }
  if (armG.aggregate.faceOps !== 0 || armB.aggregate.scpStubOps !== 0 || armB.aggregate.recoveryOps !== 0 || baseline.aggregate.scpStubOps !== 0) {
    exactOk = false;
  }
  const rows = fixture.rows[cluster.id];
  if (!rows) exactOk = false;
  else {
    for (const row of [...rows.baseline, ...rows.B, ...rows.G]) {
      if (!row.bitExact || !row.probeRejected || row.faceMismatch) exactOk = false;
    }
    if (rows.G.some((row) => row.reused && (row.scpStubOps !== 0 || row.recoveryOps !== 0 || row.faceOps !== 0))) exactOk = false;
    if (rows.G.some((row) => !row.reused && row.faceOps !== 0)) exactOk = false;
    if (rows.B.some((row) => row.scpStubOps !== 0 || row.recoveryOps !== 0)) exactOk = false;
  }
}
check("every evaluated cluster is bit-exact, fully verified, and rejects every probe", exactOk);
check("every communication, barrier, stub, and recovery cost is inside totalOps", accountedOk);

const priorSeeds = new Set<number>([
  ...reservedSeeds(),
  ...V0_FRESH_SEEDS,
  ...V01_FRESH_SEEDS,
  ...V02_FRESH_SEEDS,
  ...V03_FRESH_SEEDS,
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
  if (!name.endsWith(".json") || name.startsWith("virtual-silicon-v0.4")) continue;
  collectSeeds(JSON.parse(read(`fixtures/capability/${name}`)), "", priorSeeds);
}
check("fresh seeds are disjoint from reserved seeds and earlier fixture seed fields",
  FRESH_SEEDS.length === 8
  && new Set(FRESH_SEEDS).size === 8
  && FRESH_SEEDS.every((seed) => !priorSeeds.has(seed)));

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
  "src/lib/capability/engine/virtual-silicon/suite-v04.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  V04_FIXTURE_PATH,
  V04_PREREG_PATH,
]);
seedAllow.add("fixtures/capability/ar-6.1-p1.json"); // agent-runtime AR-6.1: its measured floats happen to contain these seeds' digits; they are not seeds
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
const seedHits: string[] = [];
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src"), ...walk("hw")]) {
  if (seedAllow.has(rel)) continue;
  if (!/\.(ts|tsx|js|jsx|json|md|v|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS) {
    if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
  }
}
check("fresh seeds have no prior occurrence outside the V0.4 schedule", seedHits.length === 0, seedHits.slice(0, 8).join(", "));

const changed = new Set<string>();
const diff = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" });
const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" });
for (const line of `${diff}\n${untracked}`.split("\n")) {
  const rel = line.trim();
  if (rel) changed.add(rel);
}
const allow = new Set([
  "package.json",
  "README.md",
  "src/app/workbench/virtual-silicon/page.tsx",
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/lib/capability/engine/virtual-silicon/cluster-v04.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v04.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v04.ts",
  "scripts/virtual-silicon-v0.4-benchmark.ts",
  "scripts/check-virtual-silicon-v0.4.ts",
  V04_FIXTURE_PATH,
  V04_PREREG_PATH,
  "src/lib/capability/customer-savings.ts",
  "src/lib/capability/acquisition-gate-audit.ts",
  "src/components/capability/CustomerSavingsSection.tsx",
  "src/components/capability/AcquisitionGateAudit.tsx",
  "scripts/check-customer-savings.ts",
  "src/app/workbench/compute-proof/page.tsx",
  "src/app/workbench/acquisition/page.tsx",
  "src/app/workbench/opportunity/page.tsx",
]);
const v04Immutable = new Set([
  "src/lib/capability/engine/virtual-silicon/cluster-v04.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v04.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v04.ts",
  "scripts/virtual-silicon-v0.4-benchmark.ts",
  V04_FIXTURE_PATH,
  V04_PREREG_PATH,
]);
const laterMilestone = /(?:^|\/)(?:virtual-silicon-v0\.5(?:-prereg)?\.json|virtual-silicon-v0\.5-benchmark\.ts|check-virtual-silicon-v0\.5\.ts|edge-nodes-v05\.ts|suite-v05\.ts|benchmark-v05\.ts|virtual-silicon-v0\.6(?:-prereg)?\.json|virtual-silicon-v0\.6-benchmark\.ts|check-virtual-silicon-v0\.6\.ts|edge-nodes-v06\.ts|suite-v06\.ts|benchmark-v06\.ts|virtual-silicon-v0\.7(?:-prereg)?\.json|virtual-silicon-v0\.7-benchmark\.ts|check-virtual-silicon-v0\.7\.ts|tetrahedral-unit-v07\.ts|suite-v07\.ts|benchmark-v07\.ts|virtual-silicon-v0\.8(?:-prereg)?\.json|virtual-silicon-v0\.8-benchmark\.ts|check-virtual-silicon-v0\.8\.ts|hierarchy-v08\.ts|cluster-v08\.ts|routing-v08\.ts|accounting-v08\.ts|benchmark-v08\.ts|suite-v08\.ts|virtual-silicon-v0\.9(?:-prereg)?\.json|virtual-silicon-v0\.9-benchmark\.ts|check-virtual-silicon-v0\.9\.ts|suite-v09\.ts|self-memory-v09\.ts|hierarchy-v09\.ts|autonomy-v09\.ts|benchmark-v09\.ts|VirtualSiliconV09Section\.tsx|customer-savings\.ts|CustomerSavingsSection\.tsx|virtual-silicon-v1\.0(?:-prereg)?\.json|virtual-silicon-v1\.0-benchmark\.ts|check-virtual-silicon-v1\.0\.ts|suite-v10\.ts|persistent-memory-v10\.ts|hierarchy-v10\.ts|closed-form-v10\.ts|benchmark-v10\.ts|VirtualSiliconV10Section\.tsx|VirtualSiliconEvidenceEntry\.tsx|workbench\/acceptance\/page\.tsx|workbench\/compute-proof\/page\.tsx|workbench\/pilot\/page\.tsx|workbench\/virtual-silicon\/page\.tsx|VirtualSiliconProposal\.tsx|virtual-silicon-v1\.1(?:-prereg)?\.json|virtual-silicon-v1\.1-benchmark\.ts|check-virtual-silicon-v1\.1\.ts|suite-v11\.ts|driver-v11\.ts|experience-v11\.ts|benchmark-v11\.ts|VirtualSiliconV11Section\.tsx|check-virtual-silicon-v0\.[4-9]\.ts|check-virtual-silicon-v1\.0\.ts|virtual-silicon-v1\.1-amendment-a(?:-prereg)?\.json|virtual-silicon-v1\.1a-benchmark\.ts|check-virtual-silicon-v1\.1a\.ts|amendment-v11a\.ts|check-virtual-silicon-v1\.1\.ts|check-virtual-silicon-v0\.8\.ts|virtual-silicon-v1\.2(?:-prereg)?\.json|virtual-silicon-v1\.2-benchmark\.ts|check-virtual-silicon-v1\.2\.ts|suite-v12\.ts|estimator-v12\.ts|benchmark-v12\.ts|VirtualSiliconV12Section\.tsx|virtual-silicon-v1\.2-amendment-a(?:-prereg)?\.json|virtual-silicon-v1\.2a-benchmark\.ts|check-virtual-silicon-v1\.2a\.ts|amendment-v12a\.ts|virtual-silicon-v1\.3(?:-prereg)?\.json|virtual-silicon-v1\.3-benchmark\.ts|check-virtual-silicon-v1\.3\.ts|suite-v13\.ts|estimator-v13\.ts|driver-v13\.ts|hierarchy-v13\.ts|benchmark-v13\.ts|VirtualSiliconV13Section\.tsx|virtual-silicon-v1\.3-amendment-a(?:-prereg)?\.json|virtual-silicon-v1\.3a-benchmark\.ts|check-virtual-silicon-v1\.3a\.ts|amendment-v13a\.ts|virtual-silicon-v1\.4(?:-prereg)?\.json|virtual-silicon-v1\.4-benchmark\.ts|check-virtual-silicon-v1\.4\.ts|suite-v14\.ts|estimator-v14\.ts|benchmark-v14\.ts|VirtualSiliconV14Section\.tsx)$/;
const immutableTouched = [...changed].filter((rel) => v04Immutable.has(rel));
check("V0.4 engine, benchmark, and fixtures stay untouched", immutableTouched.length === 0, immutableTouched.join(", "));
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
check("the diff stays inside the V0.4 allow list, the customer-savings surfaces, or a later recorded milestone", unexpected.length === 0, unexpected.join(", "));
const frozen = [...changed].filter((rel) => (
  rel.startsWith("src/lib/level4/")
  || rel.startsWith("hw/scp4d/")
  || rel === "fixtures/capability/virtual-silicon-v0.json"
  || rel === "fixtures/capability/virtual-silicon-v0-prereg.json"
  || rel === "fixtures/capability/virtual-silicon-v0.1.json"
  || rel === "fixtures/capability/virtual-silicon-v0.1-prereg.json"
  || rel === "fixtures/capability/virtual-silicon-v0.2.json"
  || rel === "fixtures/capability/virtual-silicon-v0.2-prereg.json"
  || rel === "fixtures/capability/virtual-silicon-v0.3.json"
  || rel === "fixtures/capability/virtual-silicon-v0.3-prereg.json"
  || rel === "fixtures/capability/virtual-silicon-v0.3-rtl.json"
  || rel === "src/lib/capability/engine/virtual-silicon/cell.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/memory.ts"
  || rel === "src/lib/capability/engine/virtual-silicon/skip-recovery.ts"
));
check("Level 4, production RTL, and V0 through V0.3 fixtures are untouched", frozen.length === 0, frozen.join(", "));

const importEngine = /from\s+["'][^"']*virtual-silicon|import\s*\(\s*["'][^"']*virtual-silicon|require\s*\(\s*["'][^"']*virtual-silicon/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const importers: string[] = [];
for (const rel of [...walk("src/app").filter((item) => routeFile.test(item)), ...walk("src/lib/level4")]) {
  if (rel === "src/app/workbench/virtual-silicon/page.tsx") continue;
  if (importEngine.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports the virtual-silicon engine", importers.length === 0, importers.join(", "));

const page = read("src/app/workbench/virtual-silicon/page.tsx");
check("workbench shows the V0.4 comparison, hashes, and replay command",
  component.includes("V0.4 — Multi-cell Edge Interaction")
  && component.includes(`const V04_VERDICT: V04Verdict = "${fixture.verdict}"`)
  && component.includes("data-v04-verdict={verdict}")
  && component.includes("4D-SCP STUB")
  && component.includes("not the RTL 4D-SCP hardware")
  && component.includes("No all-to-all channel")
  && component.includes("V - E + F = 2")
  && component.includes("Failing clusters: none")
  && component.includes(PREREGISTRATION_SHA256)
  && component.includes(PREREGISTRATION_FILE_SHA256)
  && component.includes(BODY_SHA256)
  && component.includes(FILE_SHA256)
  && component.includes(V04_REPLAY_COMMAND)
  && component.includes([...FRESH_SEEDS].join(", "))
  && component.includes("LOCKED, 0 of 5")
  && component.includes("needs real board")
  && page.includes('href="#v04-multicell"')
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
  "src/lib/capability/engine/virtual-silicon/cluster-v04.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v04.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v04.ts",
  "scripts/virtual-silicon-v0.4-benchmark.ts",
  "scripts/check-virtual-silicon-v0.4.ts",
  "src/components/capability/VirtualSiliconProposal.tsx",
  "src/app/workbench/virtual-silicon/page.tsx",
  "README.md",
  V04_FIXTURE_PATH,
  V04_PREREG_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent from the V0.4 surfaces", tierHits.length === 0, tierHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.[V04_REPLAY_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v0.4-benchmark.ts"
  && pkg.scripts?.[V04_CHECK_COMMAND.replace("npm run ", "")] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v0.4.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v0.4 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v0.4 (${n} checks)`);
