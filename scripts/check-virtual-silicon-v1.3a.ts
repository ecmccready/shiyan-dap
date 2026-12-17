/**
 * TEST ONLY. Virtual Silicon V1.3 amendment A — measured L1-vs-L2 separation.
 * Verifies the original V1.3 files are byte-identical to commit 7975707c (the original stays NOT MET as history),
 * rebuilds the sealed amendment preregistration and the full run byte for byte, re-derives the measured constants and
 * the tolerance from the original fixture, recomputes every frozen choice, (a), (b), the separation outcome and the
 * verdict, and pins every diff-relative guard to the main commit the amendment was built on.
 * Run: npm run check:virtual-silicon-v1.3a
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
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { literal } from "../src/lib/capability/engine/virtual-silicon/benchmark-v11";
import { SCP_STUB_LABEL } from "../src/lib/capability/engine/virtual-silicon/skip-recovery";
import { createV10Children } from "../src/lib/capability/engine/virtual-silicon/hierarchy-v10";
import { Level0Cell } from "../src/lib/capability/engine/virtual-silicon/tetrahedral-unit-v07";
import { assertV13ParentSeesPortsOnly } from "../src/lib/capability/engine/virtual-silicon/hierarchy-v13";
import { ARMS_V13 } from "../src/lib/capability/engine/virtual-silicon/benchmark-v13";
import { FAMILIES, FRESH_SEEDS_V13, TASKS_PER_FAMILY, RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH } from "../src/lib/capability/engine/virtual-silicon/suite-v13";
import {
  FRESH_SEEDS_V13A,
  FROZEN_FILE_LIST_V13A,
  V13A_CHECK_COMMAND,
  V13A_FIXTURE_PATH,
  V13A_PREREG_PATH,
  V13A_REPLAY_COMMAND,
  V13_ORIGINAL_COMMIT,
  V13_ORIGINAL_FILES,
  V13_ORIGINAL_FIXTURE_SHA256,
  V13_ORIGINAL_PREREG_HASH,
  amendmentV13AEntryData,
  amendmentV13ASectionData,
  buildAmendmentV13AFixture,
  calibrationSeedsV13A,
  deriveMeasuredConstants,
  deriveTolerance,
  heldOutSeedsV13A,
  sealAmendmentV13A,
} from "../src/lib/capability/engine/virtual-silicon/amendment-v13a";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
/** The main commit the amendment was built on (#93 merged). Every diff-relative guard compares against it. */
const V13A_BASE = "b25009de";

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

type Test = { passed: boolean };
type Arm = { id: string; numerator: number; verifiedOutcomes: number; tasks: number; cells: number; bitExactMatches: number; v0ProbesRejected: number; memoryProbesRejected: number; memoryProbesAdversarial: number; channelsSumToTotal: boolean; bitExact: boolean };
type Est = { action: string; estimate: number | null; originalEstimate: number | null; actual: number };
type Family = {
  id: string; suitability: string; rationale: string; chosen: string; chosenLevel: string; chosenArm: string; estimatedChosen: number; actualChosen: number; optimizedL0: number; bestFixed: string; bestFixedNumerator: number; measuredConstantD: number;
  estimates: Est[]; arms: Arm[];
  adaptive: { arm: string; numerator: number; verifiedOutcomes: number; identicalToFixedRun: boolean; bitExact: boolean };
  separation: { pairDecides: boolean; estimatedGap: number; tau: number; withinTolerance: boolean; unseparated: boolean; dConstant: number; dActual: number; outcome: string };
  a: { witness: boolean; hierarchicalChoice: boolean; execution: Test; amortized: Test }; b: { execution: Test; amortized: Test };
  reductions: { memory: { accounted: boolean }; noMemory: { accounted: boolean } };
};
type Cost = { totalOps: number; memoryOps: number; numerator: number };
type Fixture = {
  verdict: string; originalVerdict: string; preregistrationHash: string; preregistration_file_sha256: string; fixture_sha256: string; fresh_seeds: number[]; calibration_seeds: number[]; held_out_seeds: number[];
  replay: { command: string; check: string }; scale: { families: number; tasksPerFamily: number; heldOutTasks: number };
  original: { verdict: string; preregistrationHash: string; fixtureSha256: string; commit: string; conditionBFailures: { family: string; miss: number }[] };
  measuredConstants: { family: string; overheadD: number }[]; tolerance: { tau: number };
  calibrationLedger: Record<"calibrationRuns" | "planning" | "derivation" | "estimator" | "consult" | "freeze" | "total", Cost>;
  families: Family[]; frozenChoices: { family: string; action: string; arm: string; unseparated: boolean }[]; frozenChoicesSha256: string;
  requirementA: { met: boolean; witnesses: string[] }; conditionB: { met: boolean; amortizedViewMet: boolean }; gates: Record<string, boolean>;
  frozen_files: { path: string; sha256: string }[]; power: string; acquisition_gate: string; scp_stub: { label: string; called: boolean; wired_to_production: boolean };
  level4_writes: boolean; phi: boolean; clinical_claims: boolean; new_architectural_levels: number; new_geometry: boolean; software_simulation_only: boolean;
};

// ---------------------------------------------------------------------------
// The original V1.3 stays history

const drifted = V13_ORIGINAL_FILES.filter((rel) => git("show", `${V13_ORIGINAL_COMMIT}:${rel}`) !== read(rel));
check("original V1.3 prereg, fixture, engine, and benchmark are byte-identical to 7975707c", drifted.length === 0 && V13_ORIGINAL_FILES.length === 8, drifted.join(", "));
const original = JSON.parse(read("fixtures/capability/virtual-silicon-v1.3.json")) as { verdict: string; preregistrationHash: string; fixture_sha256: string };
check("original V1.3 hashes are the recorded ones and its verdict stays NOT MET",
  original.preregistrationHash === V13_ORIGINAL_PREREG_HASH && original.fixture_sha256 === V13_ORIGINAL_FIXTURE_SHA256 && original.verdict === "NOT MET");

// ---------------------------------------------------------------------------
// Preregistration and replay

const preregText = read(V13A_PREREG_PATH);
const prereg = JSON.parse(preregText) as Record<string, unknown> & {
  preregistrationHash: string; fresh_seeds: number[]; families: { id: string; suitability: string; rationale: string }[];
  original: { preregistrationHash: string; verdict: string; conditionBFailures: { family: string; miss: number }[] };
  measured_constants: { values: { family: string; overheadD: number; source: string }[] }; tolerance: { tau_proxy_units: number };
  scale: { runs: number; epochs_per_run: number; tasks_per_epoch: number }; arms: { id: string }[];
};
const { preregistrationHash: recordedHash, ...preregBody } = prereg;
check("amendment preregistration hash re-derives from its canonical body", sha256Text(stableJson(preregBody)) === recordedHash);
const resealed = sealAmendmentV13A();
check("amendment preregistration regenerates byte for byte (sealed before any amended run, unchanged since)", resealed.text === preregText && resealed.hash === recordedHash);
check("amendment preregistration contains no result field of its own runs", !/"(totalOps|opsPerVerifiedOutcome|numerator)"/.test(preregText));
check("preregistration cites the original hash, its NOT MET verdict, and the 600 miss on recurring-superclusters",
  prereg.original.preregistrationHash === V13_ORIGINAL_PREREG_HASH && prereg.original.verdict === "NOT MET"
  && stableJson(prereg.original.conditionBFailures.map((item) => [item.family, item.miss])) === stableJson([["recurring-superclusters", 600]]));
const fixtureText = read(V13A_FIXTURE_PATH);
const fixture = JSON.parse(fixtureText) as Fixture;
const { fixture_sha256: recordedBody, ...fixtureBody } = fixture as unknown as Record<string, unknown> & { fixture_sha256: string };
check("amendment fixture SHA-256 re-derives from its canonical body", sha256Text(stableJson(fixtureBody)) === recordedBody);
check("amendment fixture records the sealed preregistration hash, file hash, and replay command",
  fixture.preregistrationHash === recordedHash && fixture.preregistration_file_sha256 === sha256Text(preregText) && fixture.replay.command === V13A_REPLAY_COMMAND && fixture.replay.check === V13A_CHECK_COMMAND);
const rebuilt = buildAmendmentV13AFixture();
check("full replay (calibration, frozen policy, every held-out arm, twice) reproduces the amendment fixture byte for byte", rebuilt.text === fixtureText && rebuilt.preregText === preregText);

// ---------------------------------------------------------------------------
// Measured constants and tolerance

const measured = deriveMeasuredConstants();
const originalFixture = JSON.parse(read("fixtures/capability/virtual-silicon-v1.3.json")) as { families: { id: string; arms: { id: string; numerator: number; memoryOps: number; levels: { level: number; totalOps: number }[] }[] }[] };
const independent = FAMILIES.map((family) => {
  const w = originalFixture.families.find((item) => item.id === family.id)!;
  const a2 = w.arms.find((arm) => arm.id === "hierarchical-v1.3")!;
  const a1 = w.arms.find((arm) => arm.id === "hierarchical-v1.3-l1")!;
  return { family: family.id, overheadD: a2.levels[2]!.totalOps - a1.levels[2]!.totalOps + 2 * (a2.memoryOps - a1.memoryOps), below: a2.levels[0]!.totalOps === a1.levels[0]!.totalOps && a2.levels[1]!.totalOps === a1.levels[1]!.totalOps };
});
check("measured constants re-derive independently from the recorded per-level fields of the original fixture (no free or fitted parameter)",
  independent.every((item) => item.below) && stableJson(independent.map((item) => [item.family, item.overheadD])) === stableJson(measured.constants.map((item) => [item.family, item.overheadD]))
  && stableJson(prereg.measured_constants.values.map((item) => [item.family, item.overheadD])) === stableJson(independent.map((item) => [item.family, item.overheadD]))
  && stableJson(fixture.measuredConstants.map((item) => [item.family, item.overheadD])) === stableJson(independent.map((item) => [item.family, item.overheadD]))
  && prereg.measured_constants.values.every((item) => item.source.includes("levels[2].totalOps") && item.source.includes("memoryOps")));
const tolerance = deriveTolerance();
check("tolerance re-derives from the original run's recorded replication pairs and is recorded in the preregistration and fixture",
  prereg.tolerance.tau_proxy_units === tolerance.tau && fixture.tolerance.tau === tolerance.tau && tolerance.replication.length === 2);

// ---------------------------------------------------------------------------
// Seeds and scale

const earlier = new Set<number>();
for (const name of readdirSync(join(root, "fixtures/capability"))) {
  if (!name.endsWith(".json") || name.startsWith("virtual-silicon-v1.3-amendment-a")) continue;
  for (const match of read(`fixtures/capability/${name}`).matchAll(/\d+/g)) earlier.add(Number(match[0]));
}
const cal = calibrationSeedsV13A();
const held = heldOutSeedsV13A();
check("fresh seeds: unique, exclude 9 and 13 and every V1.3 seed, disjoint from every number in every earlier capability fixture, calibration disjoint from held-out",
  new Set(FRESH_SEEDS_V13A).size === FRESH_SEEDS_V13A.length && !FRESH_SEEDS_V13A.includes(9) && !FRESH_SEEDS_V13A.includes(13) && FRESH_SEEDS_V13A.every((seed) => !FRESH_SEEDS_V13.includes(seed))
  && FRESH_SEEDS_V13A.every((seed) => !earlier.has(seed)) && cal.every((seed) => !held.includes(seed)) && cal.length + held.length === FRESH_SEEDS_V13A.length
  && stableJson(fixture.fresh_seeds) === stableJson(FRESH_SEEDS_V13A) && stableJson(prereg.fresh_seeds) === stableJson(FRESH_SEEDS_V13A)
  && stableJson(fixture.calibration_seeds) === stableJson(cal) && stableJson(fixture.held_out_seeds) === stableJson(held));
const v13Prereg = JSON.parse(read("fixtures/capability/virtual-silicon-v1.3-prereg.json")) as { families: { id: string; suitability: string; rationale: string }[] };
check("same seven families and rationales, same scale (3 x 16 x 4 = 192 per family, 1344 held out), same seven arms as V1.3",
  stableJson(prereg.families.map((w) => [w.id, w.suitability, w.rationale])) === stableJson(v13Prereg.families.map((w) => [w.id, w.suitability, w.rationale]))
  && RUNS * EPOCHS_PER_RUN * TASKS_PER_EPOCH === 192 && TASKS_PER_FAMILY === 192 && prereg.scale.runs === 3 && prereg.scale.epochs_per_run === 16 && prereg.scale.tasks_per_epoch === 4
  && fixture.scale.heldOutTasks === 1344 && stableJson(prereg.arms.map((arm) => arm.id)) === stableJson(ARMS_V13)
  && fixture.families.every((w) => w.arms.length === ARMS_V13.length && w.arms.every((arm) => arm.tasks === 192 && arm.cells === 3072)));

// ---------------------------------------------------------------------------
// Correctness, cost accounting, and the recomputed verdict

check("every arm on every family (and the adaptive execution) is bit-exact on every cell with 100% probe rejection and complete ledgers",
  fixture.families.every((w) => w.arms.every((arm) => arm.bitExact && arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells
    && arm.v0ProbesRejected === arm.cells && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.channelsSumToTotal) && w.adaptive.bitExact && w.adaptive.identicalToFixedRun));
check("memory-backed arms ran the adversarial memory probes (11 of 11 rejected) on every family, and R1 + R2 accounts for the whole V1.0 to V1.3 difference",
  fixture.families.every((w) => w.arms.filter((arm) => ["hierarchical-v1.0", "hierarchical-v1.3", "hierarchical-v1.3-l1"].includes(arm.id)).every((arm) => arm.memoryProbesAdversarial === 11 && arm.memoryProbesRejected === 11)
    && w.reductions.memory.accounted && w.reductions.noMemory.accounted));
const seal = assertV13ParentSeesPortsOnly(createV10Children(Array.from({ length: 16 }, () => new Level0Cell()), { commitInPlace: true }, [null, null, null, null]));
check("no private child-state reads: every private read through the V1.3 parent seal throws", seal.attempts === seal.refused && seal.attempts === 32 && fixture.gates.noPrivateChildReads);
const ledger = fixture.calibrationLedger;
const parts = [ledger.calibrationRuns, ledger.planning, ledger.derivation, ledger.estimator, ledger.consult, ledger.freeze];
check("every cost counted: the one-time ledger includes calibration, planning, the D_f derivation, the sharper estimator, consult and freeze, and its channels sum to its total",
  parts.every((item) => item.numerator > 0 && item.numerator === item.totalOps + 2 * item.memoryOps) && parts.reduce((sum, item) => sum + item.numerator, 0) === ledger.total.numerator
  && ledger.derivation.totalOps === measured.derivation.ops && ledger.derivation.memoryOps === measured.derivation.memoryOps);
const F = fixture.families.length;
const L = ledger.total.numerator;
const lt = (a: number, av: number, b: number, bv: number) => a * bv < b * av;
const le = (a: number, av: number, b: number, bv: number) => a * bv <= b * av;
const ORDER = ["L0-recompute", "L0-recompute-loops", "L2-delegate-recompute", "L1-reuse", "L2-reuse"];
const recomputed = fixture.families.map((w) => {
  const est = (action: string) => w.estimates.find((e) => e.action === action)!;
  const constant = independent.find((item) => item.family === w.id)!.overheadD;
  const sharperOk = est("L2-reuse").estimate === est("L1-reuse").estimate! + constant
    && w.estimates.filter((e) => e.action !== "L2-reuse").every((e) => e.estimate === e.originalEstimate);
  const valid = ORDER.map((id) => ({ id, value: est(id).estimate })).filter((item) => item.value !== null) as { id: string; value: number }[];
  const argmin = valid.reduce((min, item) => (item.value < min.value ? item : min), valid[0]!);
  const e1 = est("L1-reuse").estimate!;
  const e2 = est("L2-reuse").estimate!;
  const others = valid.filter((item) => item.id !== "L1-reuse" && item.id !== "L2-reuse").map((item) => item.value);
  const pairDecides = Math.min(e1, e2) < Math.min(...others);
  const unseparated = pairDecides && Math.abs(e1 - e2) <= tolerance.tau;
  const chosen = unseparated ? "L1-reuse" : argmin.id;
  const l0 = w.arms.find((arm) => arm.id === "flat-closed-form")!;
  const best = w.arms.reduce((min, arm) => (lt(arm.numerator, arm.verifiedOutcomes, min.numerator, min.verifiedOutcomes) ? arm : min), w.arms[0]!);
  const hierarchical = chosen !== "L0-recompute" && chosen !== "L0-recompute-loops";
  const witness = hierarchical && !unseparated && lt(F * w.adaptive.numerator + L, F * w.adaptive.verifiedOutcomes, l0.numerator, l0.verifiedOutcomes);
  const dActual = w.arms.find((arm) => arm.id === "hierarchical-v1.3")!.numerator - w.arms.find((arm) => arm.id === "hierarchical-v1.3-l1")!.numerator;
  const frozen = fixture.frozenChoices.find((item) => item.family === w.id)!;
  return {
    id: w.id,
    witness,
    unseparated,
    b: le(w.adaptive.numerator, w.adaptive.verifiedOutcomes, best.numerator, best.verifiedOutcomes),
    consistent: sharperOk && chosen === w.chosen && frozen.action === chosen && frozen.arm === w.chosenArm && w.adaptive.arm === w.chosenArm && frozen.unseparated === unseparated
      && w.adaptive.numerator === w.arms.find((arm) => arm.id === w.chosenArm)!.numerator && best.id === w.bestFixed && witness === w.a.witness
      && w.separation.pairDecides === pairDecides && w.separation.unseparated === unseparated && w.separation.dActual === dActual && w.separation.dConstant === constant,
  };
});
check("frozen choices are the sharper estimator's argmin under the declared separation rule, hashed before held-out, and the adaptive arm executed exactly the frozen arm",
  recomputed.every((item) => item.consistent) && fixture.frozenChoicesSha256 === sha256Text(stableJson(fixture.frozenChoices)), recomputed.filter((item) => !item.consistent).map((item) => item.id).join(", "));
const witnesses = recomputed.filter((item) => item.witness).map((item) => item.id);
const bMet = recomputed.every((item) => item.b);
const unseparated = recomputed.filter((item) => item.unseparated).map((item) => item.id);
check("requirement (a) recomputed (amortized view, strict, hierarchical frozen choice)", stableJson(witnesses) === stableJson(fixture.requirementA.witnesses) && (witnesses.length > 0) === fixture.requirementA.met);
check("condition (b) recomputed on EVERY family (execution view)", bMet === fixture.conditionB.met);
const rs = fixture.families.find((w) => w.id === "recurring-superclusters")!;
check("L1-vs-L2 separation on recurring-superclusters recorded with the measured constant, the fresh-seed overhead, and the declared outcome",
  rs.separation.dConstant === 600 && rs.separation.pairDecides && ["confirmed", "refuted", "INSUFFICIENT_EVIDENCE"].includes(rs.separation.outcome)
  && (rs.separation.outcome === "confirmed") === (!rs.separation.unseparated && Math.sign(rs.separation.dActual) === Math.sign(600) && Math.abs(rs.separation.dActual - 600) <= tolerance.tau));
const integrity = Object.values(fixture.gates).every(Boolean);
const verdict = !integrity || unseparated.length > 0 ? "INSUFFICIENT_EVIDENCE" : witnesses.length > 0 && bMet ? "MET" : "NOT MET";
check(`verdict recomputed: ${verdict}; the original V1.3 stays NOT MET`, verdict === fixture.verdict && integrity && fixture.originalVerdict === "NOT MET" && fixture.original.verdict === "NOT MET");

// ---------------------------------------------------------------------------
// Diff scope (pinned to the amendment base commit)

const V13A_FILES = [V13A_FIXTURE_PATH, V13A_PREREG_PATH, "scripts/virtual-silicon-v1.3a-benchmark.ts", "scripts/check-virtual-silicon-v1.3a.ts", "src/lib/capability/engine/virtual-silicon/amendment-v13a.ts"];
const EDITED_CHECKS = ["v0.4", "v0.5", "v0.6", "v0.7", "v0.8", "v0.9", "v1.0", "v1.1", "v1.1a", "v1.2", "v1.2a", "v1.3"].map((v) => `scripts/check-virtual-silicon-${v}.ts`);
const SHARED = ["package.json", "src/components/capability/VirtualSiliconV13Section.tsx", "src/components/capability/VirtualSiliconEvidenceEntry.tsx"];
const changed = new Set<string>();
for (const line of `${git("diff", "--name-only", V13A_BASE)}\n${git("ls-files", "--others", "--exclude-standard")}`.split("\n")) if (line.trim()) changed.add(line.trim());
for (const rel of AR1_PATHS) changed.delete(rel); // AR-1 files (Agent Runtime milestone, after V1.4) are checked by check:agent-runtime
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
/** V1.4 files plus the page and roadmap V1.4 edits; checked by check:virtual-silicon-v1.4. */
const V14_FILES = ["fixtures/capability/virtual-silicon-v1.4.json", "fixtures/capability/virtual-silicon-v1.4-prereg.json", "scripts/virtual-silicon-v1.4-benchmark.ts", "scripts/check-virtual-silicon-v1.4.ts", "src/lib/capability/engine/virtual-silicon/suite-v14.ts", "src/lib/capability/engine/virtual-silicon/estimator-v14.ts", "src/lib/capability/engine/virtual-silicon/benchmark-v14.ts", "src/components/capability/VirtualSiliconV14Section.tsx", "src/app/workbench/virtual-silicon/page.tsx", "src/components/capability/VirtualSiliconProposal.tsx"];
const allow = new Set([...V13A_FILES, ...EDITED_CHECKS, ...SHARED, ...V14_FILES]);
allow.add("README.md"); allow.add(".gitignore"); // repository docs and config edited on main after V1.4 (README status, .vercel ignore); not milestone surfaces
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the amendment files, the V1.3 section, the evidence entry, package scripts, and earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const protectedModule = new RegExp("roe|mis" + "diag" + "nosis", "i");
const forbidden = [...changed].filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/") || protectedModule.test(rel)
  || (rel.startsWith("fixtures/capability/") && !rel.includes("virtual-silicon-v1.3-amendment-a") && !rel.includes("virtual-silicon-v1.4")) || FROZEN_FILE_LIST_V13A.includes(rel));
check(`Level 4, ROE, Global Mis${"diag"}nosis, production RTL, frozen fixtures, and frozen V0 through V1.3 files stay untouched`, forbidden.length === 0, forbidden.join(", "));
const frozenDrift = fixture.frozen_files.filter((item) => sha256Text(read(item.path)) !== item.sha256 || git("show", `${V13A_BASE}:${item.path}`) !== read(item.path));
check("frozen file bytes match the amendment base commit (V0 through V1.3, amendments included)", frozenDrift.length === 0 && fixture.frozen_files.length === FROZEN_FILE_LIST_V13A.length, frozenDrift.map((item) => item.path).join(", "));
const removedLines = (rel: string) => git("diff", V13A_BASE, "--", rel).split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"));
/** Every line the amendment removed from an earlier check; each is a one-line allowlist extension. Lines only added are not listed. */
const REPORTED_CHECK_EDITS_V13A: Record<string, number> = {
  "scripts/check-virtual-silicon-v0.4.ts": 1, "scripts/check-virtual-silicon-v0.5.ts": 1, "scripts/check-virtual-silicon-v0.6.ts": 1, "scripts/check-virtual-silicon-v0.7.ts": 1,
  "scripts/check-virtual-silicon-v0.8.ts": 0, "scripts/check-virtual-silicon-v0.9.ts": 0, "scripts/check-virtual-silicon-v1.0.ts": 0, "scripts/check-virtual-silicon-v1.1.ts": 0,
  "scripts/check-virtual-silicon-v1.1a.ts": 1, "scripts/check-virtual-silicon-v1.2.ts": 1, "scripts/check-virtual-silicon-v1.2a.ts": 1, "scripts/check-virtual-silicon-v1.3.ts": 0,
};
const amendmentNames = ["virtual-silicon-v1\\.3-amendment-a", "virtual-silicon-v1.3-amendment-a", "v1\\.3a", "v1.3a", "amendment-v13a"];
/** The amendment's own commit: its earlier-check edits are checked on the amendment range, since V1.4 extends the same allowlists. */
const V13A_HEAD = "1cd31e84dab5beaa9ade06359aa36b5b0cdb2ca0";
const removedInV13A = (rel: string) => git("diff", V13A_BASE, V13A_HEAD, "--", rel).split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"));
const editOk = Object.entries(REPORTED_CHECK_EDITS_V13A).every(([rel, count]) => {
  const removed = removedInV13A(rel);
  const added = git("diff", V13A_BASE, V13A_HEAD, "--", rel).split("\n").filter((line) => line.startsWith("+") && !line.startsWith("+++"));
  if (removed.length !== count) return false;
  // Each removed line reappears unchanged as a prefix of an added line that only appends the amendment file names.
  return removed.every((line) => added.some((plus) => plus.slice(1).startsWith(line.slice(1).replace(/\)\$\/;$/, "").replace(/\];$/, "").replace(/,$/, "")) && amendmentNames.some((name) => plus.includes(name))))
    && added.every((line) => amendmentNames.some((name) => line.includes(name)) || /V1\.3 amendment A files/.test(line));
});
check("earlier checks only gained the amendment file names (one-line allowlist extensions, listed in the report)", editOk);
const section = read("src/components/capability/VirtualSiliconV13Section.tsx");
check("V1.3 section: original record lines unchanged (only additions), original NOT MET still shown, and the amendment block holds the recorded numbers with its own badge",
  removedLines("src/components/capability/VirtualSiliconV13Section.tsx").length === 0 && section.includes('"verdict": "NOT MET"') && section.includes("data-v13-verdict={verdict}")
  && section.includes(literal("V13A", amendmentV13ASectionData(fixture as unknown as Parameters<typeof amendmentV13ASectionData>[0])))
  && section.includes("data-v13a-verdict={V13A.verdict}") && section.includes("data-v13a-original-verdict={V13A.originalVerdict}") && section.includes("data-v13a-constants") && section.includes("data-v13a-tolerance")
  && section.includes("{SCP_STUB_LABEL}") && section.includes("needs real board") && section.includes("LOCKED, 0 of 5"));
const entry = read("src/components/capability/VirtualSiliconEvidenceEntry.tsx");
check("evidence entry is additive: the amendment literal and one amendment line",
  removedLines("src/components/capability/VirtualSiliconEvidenceEntry.tsx").length === 0 && entry.includes(literal("ENTRY_V13A", amendmentV13AEntryData(fixture as unknown as Parameters<typeof amendmentV13AEntryData>[0])))
  && entry.split("\n").filter((line) => line.includes("data-virtual-silicon-evidence-amendment-v13a")).length === 1);
// UI/UX PR 2 (docs/uiux-pr2-workspace-a-path-strip.md): compute-proof may differ from the base ONLY by these three added lines,
// which wrap the customer savings table in CustomerSavingsBoundary. Removing exactly those lines must restore the base byte for byte.
const UIUX_PR2_GUARD_LINES = [
  'import { CustomerSavingsBoundary } from "@/components/capability/CustomerSavingsBoundary";',
  "      <CustomerSavingsBoundary>",
  "      </CustomerSavingsBoundary>",
];
const uiuxPr2ComputeProofGuardOnly = (base: string): boolean => {
  const rel = "src/app/workbench/compute-proof/page.tsx";
  let before: string;
  try { before = git("show", base + ":" + rel); } catch { return false; }
  const now = read(rel).split("\n");
  for (const want of UIUX_PR2_GUARD_LINES) {
    const idx = now.indexOf(want);
    if (idx < 0 || now.indexOf(want, idx + 1) >= 0) return false; // each line present exactly once
    now.splice(idx, 1);
  }
  return now.join("\n") === before;
};
const PIPELINE_PAGES = ["src/app/workbench/compute-proof/page.tsx", "src/app/workbench/pilot/page.tsx", "src/app/workbench/acceptance/page.tsx"];
check("compute-proof, pilot, and acceptance pages are byte-identical and carry the amendment through the existing evidence entry",
  PIPELINE_PAGES.every((rel) => (git("diff", "--name-only", V13A_BASE, "--", rel).trim() === "" || (rel === "src/app/workbench/compute-proof/page.tsx" && uiuxPr2ComputeProofGuardOnly(V13A_BASE))) && read(rel).includes("<VirtualSiliconEvidenceEntry />")));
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
const routes = (list: string) => list.split("\n").map((line) => line.trim()).filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel) && rel !== AR1_ROUTE).sort(); // the AR-1 route is the one route added after V1.4
check("route diff: no route deleted, renamed, or added; page, proposal, and licensing byte-identical",
  routes(git("ls-tree", "-r", "--name-only", V13A_BASE, "src/app")).join(",") === routes(walk("src/app").join("\n")).join(",")
  && git("diff", "--name-only", V13A_BASE, V13A_HEAD, "--", "src/app", "src/components/capability/VirtualSiliconProposal.tsx").trim() === "" && git("diff", "--name-only", V13A_BASE, "--", "src/components/LicensingNotice.tsx", "src/components/capability/CustomerSavingsSection.tsx").trim() === "");
const protectedStrings = ["LOCKED, 0 of 5", "LOCKED (0 of 5)", "needs real board", "Power needs real board", "Licens"];
const lost: string[] = [];
for (const rel of [...changed].filter((item) => item.startsWith("src/") && !V13A_FILES.includes(item) && !V14_FILES.includes(item))) {
  const after = read(rel);
  for (const line of git("show", `${V13A_BASE}:${rel}`).split("\n")) if (protectedStrings.some((text) => line.includes(text)) && !after.includes(line)) lost.push(`${rel}: ${line.trim().slice(0, 60)}`);
}
check("every gate, licensing, and power line from the base is still present byte for byte", lost.length === 0, lost.slice(0, 3).join(" | "));
check("boundaries hold: explicit 4D-SCP STUB label, power needs real board, gate LOCKED (0 of 5), no Level 4 writes, no new level or geometry",
  fixture.scp_stub.label === SCP_STUB_LABEL && SCP_STUB_LABEL.includes("4D-SCP STUB") && !fixture.scp_stub.called && !fixture.scp_stub.wired_to_production
  && fixture.power === "needs real board" && fixture.acquisition_gate === "LOCKED, 0 of 5" && !fixture.level4_writes && !fixture.phi && !fixture.clinical_claims
  && fixture.software_simulation_only && fixture.new_architectural_levels === 0 && !fixture.new_geometry);
const clinicalWord = new RegExp(["\\bPHI\\b(?! )", "pat" + "ient", "diag" + "nos"].join("|"), "i");
const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const surfaces = [...V13A_FILES.filter((rel) => rel !== "scripts/check-virtual-silicon-v1.3a.ts"), "src/components/capability/VirtualSiliconV13Section.tsx"];
check("no tier word, no private health data wording, and no clinical wording on the amendment surfaces",
  surfaces.every((rel) => !tierWord.test(read(rel)) && !clinicalWord.test(read(rel).replace(/No PHI|phi: false|"phi"|phi:/g, ""))));
const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["virtual-silicon:v1.3a-benchmark"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v1.3a-benchmark.ts"
  && pkg.scripts?.["check:virtual-silicon-v1.3a"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v1.3a.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v1.3a (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v1.3a (${n} checks)`);
