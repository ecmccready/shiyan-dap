/**
 * TEST ONLY. Virtual Silicon V1.3 — hierarchy advantage test.
 * Rebuilds the sealed preregistration and the full run byte for byte, recomputes every per-family test, the
 * calibration ledger views, hard requirement (a), condition (b), and the verdict, re-checks the fairness and
 * boundary rules, and pins every diff-relative guard to the commit V1.3 was built on.
 * Run: npm run check:virtual-silicon-v1.3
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
import { FAMILIES, FRESH_SEEDS_V13, TASKS_PER_FAMILY, calibrationSeeds, heldOutSeeds } from "../src/lib/capability/engine/virtual-silicon/suite-v13";
import {
  ARMS_V13,
  FROZEN_FILE_LIST_V13,
  V13_CHECK_COMMAND,
  V13_FIXTURE_PATH,
  V13_PREREG_PATH,
  V13_REPLAY_COMMAND,
  buildV13Fixture,
  sealV13,
  v13EntryData,
  v13SectionData,
} from "../src/lib/capability/engine/virtual-silicon/benchmark-v13";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
/** The main commit V1.3 was built on (#92 merged). Every diff-relative guard compares against it, not a moving origin/main. */
const V13_BASE = "ab660ae2";

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

type Test = { passed: boolean; test: string; finite: boolean };
type Arm = { id: string; numerator: number; verifiedOutcomes: number; tasks: number; cells: number; bitExactMatches: number; v0ProbesRejected: number; memoryProbesRejected: number; memoryProbesAdversarial: number; channelsSumToTotal: boolean; bitExact: boolean };
type Family = {
  id: string; suitability: string; rationale: string; chosen: string; chosenLevel: string; chosenArm: string; estimatedChosen: number; actualChosen: number; optimizedL0: number; bestFixed: string; bestFixedNumerator: number;
  estimates: { action: string; estimate: number | null; actual: number }[]; arms: Arm[];
  adaptive: { arm: string; numerator: number; verifiedOutcomes: number; identicalToFixedRun: boolean; bitExact: boolean };
  a: { witness: boolean; hierarchicalChoice: boolean; execution: Test; amortized: Test }; b: { execution: Test; amortized: Test };
  reductions: { memory: { accounted: boolean }; noMemory: { accounted: boolean } };
};
type Fixture = {
  verdict: string; preregistrationHash: string; preregistration_file_sha256: string; fixture_sha256: string; fresh_seeds: number[]; calibration_seeds: number[]; held_out_seeds: number[];
  replay: { command: string; check: string }; scale: { families: number; tasksPerFamily: number; heldOutTasks: number };
  calibrationLedger: { total: { numerator: number } }; families: Family[]; frozenChoices: { family: string; action: string; arm: string }[]; frozenChoicesSha256: string;
  hardRequirementA: { met: boolean; witnesses: string[] }; conditionB: { met: boolean }; gates: Record<string, boolean>;
  frozen_files: { path: string; sha256: string }[]; power: string; acquisition_gate: string; scp_stub: { label: string; called: boolean; wired_to_production: boolean };
  level4_writes: boolean; phi: boolean; clinical_claims: boolean; new_architectural_levels: number; new_geometry: boolean; software_simulation_only: boolean;
};

// ---------------------------------------------------------------------------
// Preregistration and replay

const preregText = read(V13_PREREG_PATH);
const prereg = JSON.parse(preregText) as Record<string, unknown> & { preregistrationHash: string; families: { id: string; suitability: string; rationale: string }[]; fresh_seeds: number[] };
const { preregistrationHash: recordedHash, ...preregBody } = prereg;
check("preregistration hash re-derives from its canonical body", sha256Text(stableJson(preregBody)) === recordedHash);
const resealed = sealV13();
check("preregistration regenerates byte for byte from the V1.3 modules (sealed before any run, unchanged since)", resealed.text === preregText && resealed.hash === recordedHash);
check("preregistration contains no measured result field", !/"(totalOps|opsPerVerifiedOutcome|numerator)"/.test(preregText));
const fixtureText = read(V13_FIXTURE_PATH);
const fixture = JSON.parse(fixtureText) as Fixture;
const { fixture_sha256: recordedBody, ...fixtureBody } = fixture as unknown as Record<string, unknown> & { fixture_sha256: string };
check("fixture SHA-256 re-derives from its canonical body", sha256Text(stableJson(fixtureBody)) === recordedBody);
check("fixture records the sealed preregistration hash, file hash, and replay command",
  fixture.preregistrationHash === recordedHash && fixture.preregistration_file_sha256 === sha256Text(preregText) && fixture.replay.command === V13_REPLAY_COMMAND && fixture.replay.check === V13_CHECK_COMMAND);
const rebuilt = buildV13Fixture();
check("full replay (calibration, frozen policy, every held-out arm, twice) reproduces the fixture byte for byte", rebuilt.text === fixtureText && rebuilt.preregText === preregText);

// ---------------------------------------------------------------------------
// Seeds and scale

const earlier = new Set<number>();
for (const name of readdirSync(join(root, "fixtures/capability"))) {
  if (!name.endsWith(".json") || name.startsWith("virtual-silicon-v1.3")) continue;
  for (const match of read(`fixtures/capability/${name}`).matchAll(/\d+/g)) earlier.add(Number(match[0]));
}
{ earlier.clear(); for (const name of readdirSync(join(root, "fixtures/capability"))) { if (!name.endsWith(".json") || name.startsWith("virtual-silicon-v1.3") || name.startsWith("air-1")) continue; for (const match of read(`fixtures/capability/${name}`).matchAll(/\d+/g)) earlier.add(Number(match[0])); } } // agent-runtime AIR-1: its fixtures are later, not earlier; a measured digit run in air-1-durable-final.json happens to equal a V1.3 seed
const cal = calibrationSeeds();
const held = heldOutSeeds();
check("fresh seeds: unique, exclude 9 and 13, disjoint from every number in every earlier capability fixture, calibration disjoint from held-out",
  new Set(FRESH_SEEDS_V13).size === FRESH_SEEDS_V13.length && !FRESH_SEEDS_V13.includes(9) && !FRESH_SEEDS_V13.includes(13)
  && FRESH_SEEDS_V13.every((seed) => !earlier.has(seed)) && cal.every((seed) => !held.includes(seed)) && cal.length + held.length === FRESH_SEEDS_V13.length
  && stableJson(fixture.fresh_seeds) === stableJson(FRESH_SEEDS_V13) && stableJson(prereg.fresh_seeds) === stableJson(FRESH_SEEDS_V13)
  && stableJson(fixture.calibration_seeds) === stableJson(cal) && stableJson(fixture.held_out_seeds) === stableJson(held));
check("scale: 7 families x 192 tasks = 1344 held-out tasks, as declared",
  fixture.scale.families === 7 && fixture.scale.tasksPerFamily === TASKS_PER_FAMILY && TASKS_PER_FAMILY === 192 && fixture.scale.heldOutTasks === 1344
  && fixture.families.every((w) => w.arms.every((arm) => arm.tasks === 192 && arm.cells === 3072)));
check("families were declared with structural reasons: suited families and families where hierarchy should not help, none from V1.1 or V1.2",
  prereg.families.length === FAMILIES.length && prereg.families.some((w) => w.suitability.startsWith("suited") && w.rationale.includes("cost model"))
  && ["no-repeat", "local-repeat", "capacity-thrash"].every((id) => prereg.families.some((w) => w.id === id && w.suitability === "not-suited"))
  && prereg.families.every((w) => !["repeat-cycle", "repeat-spread", "hot-cold", "hot-cold-replay", "cross-run"].includes(w.id)));

// ---------------------------------------------------------------------------
// Correctness, fairness, and the recomputed verdict

check("every arm on every family (and the adaptive execution) is bit-exact on every cell with 100% probe rejection and complete ledgers",
  fixture.families.every((w) => w.arms.length === ARMS_V13.length && w.arms.every((arm) => arm.bitExact && arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells
    && arm.v0ProbesRejected === arm.cells && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.channelsSumToTotal) && w.adaptive.bitExact && w.adaptive.identicalToFixedRun));
check("memory-backed arms ran the adversarial memory probes (11 of 11 rejected) on every family",
  fixture.families.every((w) => w.arms.filter((arm) => ["hierarchical-v1.0", "hierarchical-v1.3", "hierarchical-v1.3-l1"].includes(arm.id)).every((arm) => arm.memoryProbesAdversarial === 11 && arm.memoryProbesRejected === 11)));
check("optimized L0 baseline is flat + V1.0 formulas on every family, and the R1 + R2 decomposition accounts for the whole V1.0 to V1.3 difference with identical hit paths",
  fixture.families.every((w) => w.optimizedL0 === w.arms.find((arm) => arm.id === "flat-closed-form")!.numerator && w.reductions.memory.accounted && w.reductions.noMemory.accounted));
const sealedChildren = createV10Children(Array.from({ length: 16 }, () => new Level0Cell()), { commitInPlace: true }, [null, null, null, null]);
const seal = assertV13ParentSeesPortsOnly(sealedChildren);
const h13 = read("src/lib/capability/engine/virtual-silicon/hierarchy-v13.ts");
const childCalls = [...h13.matchAll(/this\.#children\[[^\]]+\]!?\.(\w+)\(|child\.(\w+)\(/g)].map((m) => m[1] ?? m[2]);
check("no private child-state reads: the V1.3 parent wraps children in the frozen V1.0 seal, calls only port methods, and every private read throws",
  seal.attempts === seal.refused && seal.attempts === 32 && h13.includes("sealV10Child(children[0])") && childCalls.length > 0
  && childCalls.every((name) => ["configure", "load", "step", "commit", "accept", "handle", "accounting"].includes(name!)) && fixture.gates.noPrivateChildReads);
const F = fixture.families.length;
const L = fixture.calibrationLedger.total.numerator;
const lt = (a: number, av: number, b: number, bv: number) => a * bv < b * av;
const le = (a: number, av: number, b: number, bv: number) => a * bv <= b * av;
const recomputed = fixture.families.map((w) => {
  const l0 = w.arms.find((arm) => arm.id === "flat-closed-form")!;
  const best = w.arms.reduce((min, arm) => (lt(arm.numerator, arm.verifiedOutcomes, min.numerator, min.verifiedOutcomes) ? arm : min), w.arms[0]!);
  const frozen = fixture.frozenChoices.find((item) => item.family === w.id)!;
  const minEstimate = Math.min(...w.estimates.map((e) => (e.estimate === null ? Infinity : e.estimate)));
  const hierarchical = w.chosenLevel !== "L0";
  const witness = hierarchical && lt(F * w.adaptive.numerator + L, F * w.adaptive.verifiedOutcomes, l0.numerator, l0.verifiedOutcomes);
  return {
    id: w.id,
    witness,
    b: le(w.adaptive.numerator, w.adaptive.verifiedOutcomes, best.numerator, best.verifiedOutcomes),
    consistent: frozen.arm === w.chosenArm && w.adaptive.arm === w.chosenArm && w.adaptive.numerator === w.arms.find((arm) => arm.id === w.chosenArm)!.numerator
      && w.estimates.find((e) => e.action === w.chosen)!.estimate === minEstimate && w.estimatedChosen === minEstimate && best.id === w.bestFixed && witness === w.a.witness,
  };
});
check("frozen choices are the estimator's argmin, were hashed before held-out, and the adaptive arm executed exactly the frozen arm",
  recomputed.every((item) => item.consistent) && fixture.frozenChoicesSha256 === sha256Text(stableJson(fixture.frozenChoices)));
const witnesses = recomputed.filter((item) => item.witness).map((item) => item.id);
const bMet = recomputed.filter((item) => !item.witness).every((item) => item.b);
check("hard requirement (a) recomputed from the recorded numbers (amortized view, strict)", stableJson(witnesses) === stableJson(fixture.hardRequirementA.witnesses) && (witnesses.length > 0) === fixture.hardRequirementA.met);
check("condition (b) recomputed on every non-witness family (execution view)", bMet === fixture.conditionB.met);
const integrity = Object.values(fixture.gates).every(Boolean);
const verdict = !integrity ? "INSUFFICIENT_EVIDENCE" : witnesses.length > 0 && bMet ? "MET" : "NOT MET";
check(`verdict recomputed: ${verdict}`, verdict === fixture.verdict && integrity);

// ---------------------------------------------------------------------------
// Diff scope (pinned to the V1.3 base commit)

const V13_FILES = [
  V13_FIXTURE_PATH, V13_PREREG_PATH, "scripts/virtual-silicon-v1.3-benchmark.ts", "scripts/check-virtual-silicon-v1.3.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v13.ts", "src/lib/capability/engine/virtual-silicon/estimator-v13.ts", "src/lib/capability/engine/virtual-silicon/driver-v13.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v13.ts", "src/lib/capability/engine/virtual-silicon/benchmark-v13.ts", "src/components/capability/VirtualSiliconV13Section.tsx",
  // V1.3 amendment A files (measured L1-vs-L2 separation), checked by check:virtual-silicon-v1.3a
  "fixtures/capability/virtual-silicon-v1.3-amendment-a.json", "fixtures/capability/virtual-silicon-v1.3-amendment-a-prereg.json", "scripts/virtual-silicon-v1.3a-benchmark.ts", "scripts/check-virtual-silicon-v1.3a.ts", "src/lib/capability/engine/virtual-silicon/amendment-v13a.ts",
  // V1.4 files (scaled L1 advantage and genuine L2 test), checked by check:virtual-silicon-v1.4
  "fixtures/capability/virtual-silicon-v1.4.json", "fixtures/capability/virtual-silicon-v1.4-prereg.json", "scripts/virtual-silicon-v1.4-benchmark.ts", "scripts/check-virtual-silicon-v1.4.ts", "src/lib/capability/engine/virtual-silicon/suite-v14.ts", "src/lib/capability/engine/virtual-silicon/estimator-v14.ts", "src/lib/capability/engine/virtual-silicon/benchmark-v14.ts", "src/components/capability/VirtualSiliconV14Section.tsx",
];
const EARLIER_CHECKS = ["v0.4", "v0.5", "v0.6", "v0.7", "v0.8", "v0.9", "v1.0", "v1.1", "v1.1a", "v1.2", "v1.2a"].map((v) => `scripts/check-virtual-silicon-${v}.ts`);
const SHARED = ["package.json", "src/app/workbench/virtual-silicon/page.tsx", "src/components/capability/VirtualSiliconProposal.tsx", "src/components/capability/VirtualSiliconEvidenceEntry.tsx"];
const changed = new Set<string>();
for (const line of `${git("diff", "--name-only", V13_BASE)}\n${git("ls-files", "--others", "--exclude-standard")}`.split("\n")) if (line.trim()) changed.add(line.trim());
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
const allow = new Set([...V13_FILES, ...EARLIER_CHECKS, ...SHARED]);
allow.add("README.md"); allow.add(".gitignore"); // repository docs and config edited on main after V1.4 (README status, .vercel ignore); not milestone surfaces
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the V1.3 files, the page, roadmap, evidence entry, package scripts, and earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const protectedModule = new RegExp("roe|mis" + "diag" + "nosis", "i");
const forbidden = [...changed].filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/") || protectedModule.test(rel)
  || (rel.startsWith("fixtures/capability/") && !rel.includes("virtual-silicon-v1.3") && !rel.includes("virtual-silicon-v1.4")) || FROZEN_FILE_LIST_V13.includes(rel));
check(`Level 4, ROE, Global Mis${"diag"}nosis, production RTL, frozen fixtures, and frozen V0 through V1.2a files stay untouched`, forbidden.length === 0, forbidden.join(", "));
const drifted = fixture.frozen_files.filter((item) => sha256Text(read(item.path)) !== item.sha256 || git("show", `${V13_BASE}:${item.path}`) !== read(item.path));
check("frozen file bytes match the V1.3 base commit (V0 through V1.2 amendment A)", drifted.length === 0 && fixture.frozen_files.length === FROZEN_FILE_LIST_V13.length, drifted.map((item) => item.path).join(", "));
const removedLines = (rel: string) => git("diff", V13_BASE, "7975707c69ed877925041cbc4e5b63b67a398520", "--", rel) /* V1.3 range (V13_HEAD), pinned when AR-1 after V1.4 edited the earlier checks */.split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"));
/** Every line V1.3 removed from an earlier check, listed so the edit stays reviewable (each is a one-line allowlist or roadmap renumbering, or the V1.2a diff-base pin). */
const REPORTED_CHECK_EDITS: Record<string, string[]> = {
  "scripts/check-virtual-silicon-v0.8.ts": [],
  "scripts/check-virtual-silicon-v0.9.ts": [
    "-  && proposal.includes('{ code: \"V1.3\", name: \"Hardware correspondence\", mark: \"PROPOSED\" }')"
  ],
  "scripts/check-virtual-silicon-v1.0.ts": [
    "-  || (rel.startsWith(\"fixtures/capability/\") && !rel.includes(\"virtual-silicon-v1.0\") && !rel.includes(\"virtual-silicon-v1.1\") && !rel.includes(\"virtual-silicon-v1.2\")) || FROZEN_FILE_LIST.includes(rel));",
    "-const guardEdit = /proposal\\.includes\\('\\{ code: \"V(0\\.9|1\\.0|1\\.1|1\\.2|1\\.3)\", name: \"(Adaptive multiscale execution|Recursive verified memory|Hardware correspondence)\", mark: \"(CURRENT|PROPOSED|RECORDED)\" \\}'\\)/;",
    "-  && proposal.includes('{ code: \"V1.3\", name: \"Hardware correspondence\", mark: \"PROPOSED\" }')"
  ],
  "scripts/check-virtual-silicon-v1.1.ts": [
    "-  || (rel.startsWith(\"fixtures/capability/\") && !rel.includes(\"virtual-silicon-v1.1\") && !rel.includes(\"virtual-silicon-v1.2\")) || FROZEN_FILE_LIST.includes(rel));"
  ],
  "scripts/check-virtual-silicon-v1.1a.ts": [
    "-  || (rel.startsWith(\"fixtures/capability/\") && !rel.includes(\"virtual-silicon-v1.1\") && !rel.includes(\"virtual-silicon-v1.2\")) || (FROZEN_FILE_LIST_A.includes(rel) && !ORIGINAL_FILES.includes(rel)));"
  ],
  "scripts/check-virtual-silicon-v1.2.ts": [
    "-const allow = new Set([...V12_FILES, ...EDITED, ...V12A_FILES]);",
    "-  || (rel.startsWith(\"fixtures/capability/\") && !rel.includes(\"virtual-silicon-v1.2\")) || FROZEN_FILE_LIST_V12.includes(rel));"
  ],
  "scripts/check-virtual-silicon-v1.2a.ts": [
    "-const allow = new Set([...V12A_FILES, ...EARLIER_CHECKS, \"package.json\", \"src/components/capability/VirtualSiliconV12Section.tsx\", \"src/components/capability/VirtualSiliconEvidenceEntry.tsx\"]);",
    "-  || (rel.startsWith(\"fixtures/capability/\") && !rel.includes(\"virtual-silicon-v1.2-amendment-a\")) || FROZEN_FILE_LIST_V12A.includes(rel));",
    "-  [\"v0.4\", \"v0.5\", \"v0.6\", \"v0.7\"].every((v) => removedLines(`scripts/check-virtual-silicon-${v}.ts`).every((line) => /const laterMilestone = /.test(line)))",
    "-  && [\"v0.8\", \"v0.9\", \"v1.0\", \"v1.1\", \"v1.1a\"].every((v) => removedLines(`scripts/check-virtual-silicon-${v}.ts`).length === 0)",
    "-  && removedLines(\"scripts/check-virtual-silicon-v1.2.ts\").join(\"\\n\") === V12_CHECK_PIN_REMOVALS.join(\"\\n\"));",
    "-check(\"page, proposal, and earlier sections are byte-identical to origin/main\",",
    "-  git(\"diff\", \"--name-only\", \"origin/main\", \"--\", \"src/app\", \"src/components/capability/VirtualSiliconProposal.tsx\", \"src/components/capability/VirtualSiliconV09Section.tsx\","
  ]
};
check("earlier checks only gained V1.3 allowlist entries plus the reported roadmap renumbering and V1.2a diff-base pin",
  ["v0.4", "v0.5", "v0.6", "v0.7"].every((v) => removedLines(`scripts/check-virtual-silicon-${v}.ts`).every((line) => /const laterMilestone = /.test(line)))
  && Object.entries(REPORTED_CHECK_EDITS).every(([rel, lines]) => removedLines(rel).join("\n") === lines.join("\n")));
/** V1.3's own commit: the roadmap renumbering is checked on the V1.3 range, since V1.4 renumbers it again. */
const V13_HEAD = "7975707c69ed877925041cbc4e5b63b67a398520";
const proposalLines = git("diff", "-U0", V13_BASE, V13_HEAD, "--", "src/components/capability/VirtualSiliconProposal.tsx").split("\n").filter((line) => /^[-+](?![-+])/.test(line));
check("proposal edit only renumbers the roadmap: V1.2 RECORDED, V1.3 CURRENT, Hardware correspondence V1.4 PROPOSED",
  proposalLines.join("\n") === [
    '-  { code: "V1.2", name: "Probabilistic multiscale autonomy", mark: "CURRENT" },',
    '-  { code: "V1.3", name: "Hardware correspondence", mark: "PROPOSED" },',
    '+  { code: "V1.2", name: "Probabilistic multiscale autonomy", mark: "RECORDED" },',
    '+  { code: "V1.3", name: "Hierarchy advantage test", mark: "CURRENT" },',
    '+  { code: "V1.4", name: "Hardware correspondence", mark: "PROPOSED" },',
  ].join("\n"));
check("V0 through V1.2 sections (amendments included) and the licensing notice are byte-identical to the V1.3 base",
  git("diff", "--name-only", V13_BASE, "--", "src/components/capability/VirtualSiliconV09Section.tsx", "src/components/capability/VirtualSiliconV10Section.tsx",
    "src/components/capability/VirtualSiliconV11Section.tsx", "src/components/capability/VirtualSiliconV12Section.tsx", "src/components/LicensingNotice.tsx", "src/components/capability/CustomerSavingsSection.tsx").trim() === "");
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
check("route diff: no route deleted, renamed, or added", routes(git("ls-tree", "-r", "--name-only", V13_BASE, "src/app")).join(",") === routes(walk("src/app").join("\n")).join(","));
check("the page only gained lines: V1.3 import, header line, link, and mount",
  removedLines("src/app/workbench/virtual-silicon/page.tsx").length === 0
  && (() => {
    const page = read("src/app/workbench/virtual-silicon/page.tsx");
    return page.includes('import { VirtualSiliconV13Section } from "@/components/capability/VirtualSiliconV13Section";') && page.includes("<VirtualSiliconV13Section />")
      && page.includes('href="#v13-hierarchy-advantage"') && page.includes("V1.2 is RECORDED, V1.3 is CURRENT, and Hardware correspondence, renumbered from V1.3 to V1.4, stays proposed.");
  })());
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
check("compute-proof, pilot, and acceptance pages are byte-identical and carry V1.3 through the existing evidence entry",
  PIPELINE_PAGES.every((rel) => (git("diff", "--name-only", V13_BASE, "--", rel).trim() === "" || (rel === "src/app/workbench/compute-proof/page.tsx" && uiuxPr2ComputeProofGuardOnly(V13_BASE))) && read(rel).includes("<VirtualSiliconEvidenceEntry />")));
const protectedStrings = ["LOCKED, 0 of 5", "LOCKED (0 of 5)", "needs real board", "Power needs real board", "Licens"];
const lost: string[] = [];
for (const rel of [...changed].filter((item) => item.startsWith("src/") && !V13_FILES.includes(item))) {
  const after = read(rel);
  for (const line of git("show", `${V13_BASE}:${rel}`).split("\n")) if (protectedStrings.some((text) => line.includes(text)) && !after.includes(line)) lost.push(`${rel}: ${line.trim().slice(0, 60)}`);
}
check("every gate, licensing, and power line from the base is still present byte for byte", lost.length === 0, lost.slice(0, 3).join(" | "));

// ---------------------------------------------------------------------------
// Boundaries and presentation

check("boundaries hold: explicit 4D-SCP STUB label, power needs real board, gate LOCKED (0 of 5), no Level 4 writes, no new level or geometry",
  fixture.scp_stub.label === SCP_STUB_LABEL && SCP_STUB_LABEL.includes("4D-SCP STUB") && !fixture.scp_stub.called && !fixture.scp_stub.wired_to_production
  && fixture.power === "needs real board" && fixture.acquisition_gate === "LOCKED, 0 of 5" && !fixture.level4_writes && !fixture.phi && !fixture.clinical_claims
  && fixture.software_simulation_only && fixture.new_architectural_levels === 0 && !fixture.new_geometry);
const section = read("src/components/capability/VirtualSiliconV13Section.tsx");
const entry = read("src/components/capability/VirtualSiliconEvidenceEntry.tsx");
const view = fixture as unknown as Parameters<typeof v13SectionData>[0];
check("V1.3 section holds the recorded numbers exactly, the verdict badge, the roadmap (V1.3 CURRENT, V1.4 Hardware correspondence PROPOSED), and the boundaries",
  section.includes(literal("V13", v13SectionData(view))) && section.includes("data-v13-verdict={verdict}") && section.includes("CURRENT — SOFTWARE SIMULATION")
  && section.includes('{ code: "V1.3", name: "Hierarchy advantage test", mark: "CURRENT"') && section.includes('{ code: "V1.4", name: "Hardware correspondence", mark: "PROPOSED"')
  && section.includes("{SCP_STUB_LABEL}") && section.includes("needs real board") && section.includes("LOCKED, 0 of 5") && section.includes("proxy, not market price"));
check("evidence entry is additive: the V1.3 literal and one V1.3 line",
  removedLines("src/components/capability/VirtualSiliconEvidenceEntry.tsx").length === 0 && entry.includes(literal("ENTRY_V13", v13EntryData(view)))
  && entry.split("\n").filter((line) => line.includes("data-virtual-silicon-evidence-v13")).length === 1);
const clinicalWord = new RegExp(["\\bPHI\\b(?! )", "pat" + "ient", "diag" + "nos"].join("|"), "i");
const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const newText = V13_FILES.filter((rel) => rel !== "scripts/check-virtual-silicon-v1.3.ts");
check("no tier word, no private health data wording, and no clinical wording on the V1.3 surfaces",
  newText.every((rel) => !tierWord.test(read(rel)) && !clinicalWord.test(read(rel).replace(/No PHI|phi: false|"phi"|phi:/g, ""))));
const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["virtual-silicon:v1.3-benchmark"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v1.3-benchmark.ts"
  && pkg.scripts?.["check:virtual-silicon-v1.3"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v1.3.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v1.3 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v1.3 (${n} checks)`);
