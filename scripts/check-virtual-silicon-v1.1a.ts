/**
 * TEST ONLY. Virtual Silicon V1.1 amendment A (offline policy).
 * Proves the original sealed V1.1 files are byte-identical to the commit that recorded them, rebuilds the
 * separately sealed amendment run, and recomputes every per-workload verdict, the one-time ledger, and break-even.
 * Run: npm run check:virtual-silicon-v1.1a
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
import { reservedSeeds } from "../src/lib/capability/engine/barrier-node-suite";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { literal } from "../src/lib/capability/engine/virtual-silicon/benchmark-v11";
import {
  CALIBRATION_FAMILIES,
  FREEZE_OPS_PER_FAMILY,
  FRESH_SEEDS_A,
  FROZEN_FILE_LIST_A,
  V11A_CHECK_COMMAND,
  V11A_FIXTURE_PATH,
  V11A_PREREG_PATH,
  V11A_REPLAY_COMMAND,
  V11_ORIGINAL_COMMIT,
  amendmentEntryData,
  amendmentSectionData,
  buildAmendmentAFixture,
  seedsForA,
} from "../src/lib/capability/engine/virtual-silicon/amendment-v11a";
import { CANDIDATE_ARMS } from "../src/lib/capability/engine/virtual-silicon/driver-v11";
import { CONSULT_GATE_OPS, CONSULT_LOOKUP_OPS, CONSULT_VERIFY_OPS, DECISION_OPS, WRITE_BACK_OPS } from "../src/lib/capability/engine/virtual-silicon/experience-v11";
import { SCP_STUB_LABEL } from "../src/lib/capability/engine/virtual-silicon/skip-recovery";
import { FRESH_SEEDS as V11_FRESH_SEEDS, HELD_OUT_ORDER } from "../src/lib/capability/engine/virtual-silicon/suite-v11";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const mainFiles = new Set(git("ls-tree", "-r", "--name-only", "origin/main").split("\n").filter(Boolean));
const onMain = (rel: string) => mainFiles.has(rel);

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

type Cost = { totalOps: number; memoryOps: number; numerator: number };
type Arm = { id: string; totalOps: number; numerator: number; verifiedOutcomes: number; tasks: number; cells: number; bitExactMatches: number; v0ProbesRejected: number; memoryProbesRejected: number; memoryProbesAdversarial: number; channelsSumToTotal: boolean; bitExact: boolean; levels: { totalOps: number }[]; memoryProbeCases: { expect: string; result: string }[] };
type Fixture = Record<string, unknown> & {
  verdict: string; preregistrationHash: string; preregistration_file_sha256: string; fixture_sha256: string; fresh_seeds: number[];
  amends: { preregistrationHash: string; fixture_sha256: string; verdict: string; commit: string; edited: boolean };
  frozen: Record<string, string>;
  calibration: { family: string; seeds: number[]; arms: Arm[]; eligible: string[]; numerators: number[]; choice: string; cost: Cost }[];
  workloads: { id: string; family: string; order: number; seeds: number[]; chosen: string; heldOutCharges: Record<string, number>; fixed: Arm[]; autonomous: Cost & { verifiedOutcomes: number; bitExact: boolean }; best: string; choiceIsBest: boolean; test: string; passed: boolean; verdict: string }[];
  oneTime: Record<string, Cost>;
  experience: { writeBackAfterHeldOut: boolean; records: number; verifications: { accepted: boolean; ops: number }[]; probes: { cases: { id: string; expect: string; result: string; reasons: string[]; passed: boolean }[]; ops: number; rejected: number; adversarial: number } };
  totals: { autonomousHeldOut: number; autonomousWithOneTime: number; fixedHeldOut: Record<string, number> };
  breakEven: { against: string; perWorkload: { id: string; saving: number; heldOutRuns: number | null }[]; mixSaving: number; mixPasses: number | null }[];
  repeatability: { match: boolean; runs: number };
  v10_parity: { matches: boolean; detail: string };
  summary: { all_flat_closed_form: boolean; statement: string };
  commercialization: { label: string; customer_benefit: string };
  frozen_files: { path: string; sha256: string }[];
  scp_stub: { label: string; called: boolean; ops: number; wired_to_production: boolean };
  power: string; acquisition_gate: { line: string; met: number };
  level4_writes: boolean; phi: boolean; clinical_claims: boolean; software_simulation_only: boolean; rtl_generated: boolean; new_architectural_levels: number;
};
type Prereg = Record<string, unknown> & { preregistrationHash: string; fresh_seeds: number[]; amends: { preregistrationHash: string; verdict: string; edited: boolean }; held_out_charges: Record<string, number>; construction_note: string; reason: string };

// ---------------------------------------------------------------------------
// The original sealed V1.1 is untouched

const ORIGINAL_FILES = [
  "fixtures/capability/virtual-silicon-v1.1.json",
  "fixtures/capability/virtual-silicon-v1.1-prereg.json",
  "src/lib/capability/engine/virtual-silicon/benchmark-v11.ts",
  "src/lib/capability/engine/virtual-silicon/driver-v11.ts",
  "src/lib/capability/engine/virtual-silicon/experience-v11.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v11.ts",
  "scripts/virtual-silicon-v1.1-benchmark.ts",
];
const changedOriginal = ORIGINAL_FILES.filter((rel) => git("show", `${V11_ORIGINAL_COMMIT}:${rel}`) !== read(rel));
check(`original V1.1 fixture, preregistration, engine, and benchmark are byte-identical to ${V11_ORIGINAL_COMMIT.slice(0, 7)}`, changedOriginal.length === 0, changedOriginal.join(", "));
const original = JSON.parse(read("fixtures/capability/virtual-silicon-v1.1.json")) as { verdict: string; preregistrationHash: string; fixture_sha256: string };
check("original V1.1 verdict stays NOT MET with its sealed hash",
  original.verdict === "NOT MET" && original.preregistrationHash === "3814fc8f8cdfb452f890debb2204029f896db8436ba4b4870fc1307153e611ad");

// ---------------------------------------------------------------------------
// Rebuild and hashes

const built = buildAmendmentAFixture();
const fixture = JSON.parse(built.text) as Fixture;
const prereg = JSON.parse(built.preregText) as Prereg;
check("rebuilt amendment fixture equals the committed fixture", read(V11A_FIXTURE_PATH) === built.text);
check("rebuilt amendment preregistration equals the committed preregistration", read(V11A_PREREG_PATH) === built.preregText);
const preregBody: Record<string, unknown> = { ...prereg };
delete preregBody.preregistrationHash;
check("amendment preregistration hash recomputes", sha256Text(stableJson(preregBody)) === prereg.preregistrationHash && prereg.preregistrationHash === fixture.preregistrationHash);
const body: Record<string, unknown> = { ...fixture };
delete body.fixture_sha256;
check("amendment fixture body hash recomputes", sha256Text(stableJson(body)) === fixture.fixture_sha256 && sha256Text(built.preregText) === fixture.preregistration_file_sha256);
check("amendment preregistration holds no result fields", !/"(totalOps|opsPerVerifiedOutcome|verifiedOutcomes|numerator|verdict_result)"/.test(built.preregText));
check("amendment preregistration references the original V1.1 hash and its NOT MET result and states why it exists",
  prereg.amends.preregistrationHash === original.preregistrationHash && prereg.amends.verdict === "NOT MET" && prereg.amends.edited === false
  && fixture.amends.fixture_sha256 === original.fixture_sha256 && prereg.reason.includes("tuning") && prereg.construction_note.includes("by construction")
  && stableJson(prereg.held_out_charges) === stableJson({ consult: 0, decision: 0, dispatch: 0, write_back: 0 }));
check("measurement repeats bit-exact and the V1.0 parity still holds", fixture.repeatability.match && fixture.repeatability.runs >= 2 && fixture.v10_parity.matches && fixture.v10_parity.detail.startsWith("24 of 24"));

// ---------------------------------------------------------------------------
// Offline choice, held-out verdicts, one-time ledger, break-even

const exact = (arm: Arm) => arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells && arm.v0ProbesRejected === arm.cells
  && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.channelsSumToTotal && arm.bitExact && arm.memoryProbeCases.every((item) => item.result === item.expect);
const order = (id: string) => CANDIDATE_ARMS.indexOf(id as (typeof CANDIDATE_ARMS)[number]);
const tieMin = (arms: Arm[]) => [...arms].sort((a, b) => a.numerator * b.verifiedOutcomes - b.numerator * a.verifiedOutcomes || a.totalOps * b.verifiedOutcomes - b.totalOps * a.verifiedOutcomes || order(a.id) - order(b.id))[0]!;
const issues: string[] = [];
for (const c of fixture.calibration) {
  const candidates = CANDIDATE_ARMS.map((id) => c.arms.find((arm) => arm.id === id)!);
  if (c.choice !== tieMin(candidates.filter(exact)).id || fixture.frozen[c.family] !== c.choice) issues.push(`${c.family}: frozen choice`);
  if (c.cost.numerator !== candidates.reduce((sum, arm) => sum + arm.numerator, 0)) issues.push(`${c.family}: calibration cost`);
  if (c.seeds.join(",") !== seedsForA(`calibration:${c.family}`).join(",")) issues.push(`${c.family}: seeds`);
}
const probes = fixture.experience.probes;
const probesOk = probes.rejected === probes.adversarial && probes.cases.every((item) => item.passed) && fixture.experience.verifications.every((item) => item.accepted);
for (const w of fixture.workloads) {
  const candidates = CANDIDATE_ARMS.map((id) => w.fixed.find((arm) => arm.id === id)!);
  const chosenArm = w.fixed.find((arm) => arm.id === w.chosen)!;
  if (w.chosen !== fixture.frozen[w.family]) issues.push(`${w.id}: not the frozen choice`);
  if (Object.values(w.heldOutCharges).some((value) => value !== 0)) issues.push(`${w.id}: held-out policy charge`);
  if (w.autonomous.numerator !== chosenArm.numerator || w.autonomous.totalOps !== chosenArm.totalOps) issues.push(`${w.id}: autonomous differs from the chosen arm`);
  const best = tieMin(candidates);
  const passed = w.autonomous.numerator * best.verifiedOutcomes <= best.numerator * w.autonomous.verifiedOutcomes;
  if (w.best !== best.id || w.passed !== passed || w.test !== `${w.autonomous.numerator * best.verifiedOutcomes} <= ${best.numerator * w.autonomous.verifiedOutcomes}` || w.choiceIsBest !== (best.id === w.chosen)) issues.push(`${w.id}: test`);
  const allExact = w.fixed.every(exact) && w.autonomous.bitExact;
  const counted = w.fixed.every((arm) => arm.levels.reduce((sum, level) => sum + level.totalOps, 0) === arm.totalOps);
  if (w.verdict !== (passed && allExact && probesOk && counted ? "MET" : "NOT MET")) issues.push(`${w.id}: verdict`);
  if (w.seeds.join(",") !== seedsForA(w.id).join(",")) issues.push(`${w.id}: seeds`);
}
check("frozen choices, held-out tests, and every per-workload verdict recompute from the recorded integers", issues.length === 0, issues.slice(0, 6).join(" | "));
check("held-out workloads are the pre-declared six, including repeat-cycle, hot-cold, no-repeat, and cross-run",
  fixture.workloads.map((w) => w.id).join(",") === HELD_OUT_ORDER.map((item) => item.id).join(","));
check("overall amendment verdict recomputes",
  fixture.verdict === (fixture.workloads.every((w) => w.verdict === "MET") && fixture.v10_parity.matches && fixture.repeatability.match ? "MET" : "NOT MET"), fixture.verdict);
const families = CALIBRATION_FAMILIES.length;
const ot = fixture.oneTime;
const consultHit = CONSULT_LOOKUP_OPS + CONSULT_GATE_OPS + CONSULT_VERIFY_OPS;
const oneTimeOk = ot.calibration!.numerator === fixture.calibration.reduce((sum, c) => sum + c.cost.numerator, 0)
  && ot.decision!.totalOps === DECISION_OPS * families && ot.decision!.memoryOps === 0
  && ot.freeze!.memoryOps === FREEZE_OPS_PER_FAMILY * families
  && ot.writeBack!.memoryOps === WRITE_BACK_OPS * fixture.workloads.length && fixture.experience.records === fixture.workloads.length && fixture.experience.writeBackAfterHeldOut === true
  && ot.verification!.memoryOps === consultHit * families && ot.probeHarness!.memoryOps === probes.ops
  && ot.total!.numerator === ["calibration", "decision", "freeze", "writeBack", "verification", "probeHarness"].reduce((sum, key) => sum + ot[key]!.numerator, 0)
  && Object.values(ot).every((c) => c.numerator === c.totalOps + 2 * c.memoryOps);
check("every policy cost is booked to the one-time ledger and the ledger sums", oneTimeOk);
const beIssues: string[] = [];
const C = ot.total!.numerator;
for (const b of fixture.breakEven) {
  let mix = 0;
  for (const p of b.perWorkload) {
    const w = fixture.workloads.find((item) => item.id === p.id)!;
    const saving = w.fixed.find((arm) => arm.id === b.against)!.numerator - w.autonomous.numerator;
    mix += saving;
    if (p.saving !== saving || p.heldOutRuns !== (saving > 0 ? Math.ceil(C / saving) : null)) beIssues.push(`${b.against}:${p.id}`);
  }
  if (b.mixSaving !== mix || b.mixPasses !== (mix > 0 ? Math.ceil(C / mix) : null)) beIssues.push(`${b.against}: mix`);
}
check("break-even and total cost recompute", beIssues.length === 0 && fixture.totals.autonomousWithOneTime === fixture.totals.autonomousHeldOut + C
  && fixture.totals.autonomousHeldOut === fixture.workloads.reduce((sum, w) => sum + w.autonomous.numerator, 0), beIssues.join(", "));
const wanted: Record<string, string> = {
  "wrong-signature": "identity", "wrong-condition": "condition", "stale-generation": "generation", "wrong-generation": "generation", untagged: "admission",
  unverified: "verification:outcomes", "not-bit-exact": "verification:bit-exact", "probes-not-rejected": "verification:probes",
  "inconsistent-proxy": "verification:proxy", "self-certified-choice": "verification:choice", "mutate-admitted": "frozen",
};
check("experience, V0, and memory probes all run and reject for the right reason, controls accepted",
  probesOk && Object.keys(wanted).every((id) => probes.cases.some((item) => item.id === id && item.result === "rejected" && item.reasons.includes(wanted[id]!)))
  && probes.cases.some((item) => item.id === "valid-control" && item.result === "accepted")
  && fixture.workloads.every((w) => w.fixed.every(exact)) && fixture.calibration.every((c) => c.arms.every(exact))
  && fixture.workloads.every((w) => w.fixed.find((arm) => arm.id === "hierarchical-v1.0")!.memoryProbesAdversarial > 0));
const allFlat = fixture.workloads.every((w) => w.chosen === "flat-closed-form");
check("the all-flat outcome is stated plainly", fixture.summary.all_flat_closed_form === allFlat && (!allFlat || fixture.summary.statement.includes("did not use the hierarchy")));

// ---------------------------------------------------------------------------
// Seeds

const prior = new Set<number>([...reservedSeeds(), ...V11_FRESH_SEEDS, 9, 13]);
function collectSeeds(value: unknown, key: string): void {
  if (Array.isArray(value)) return value.forEach((item) => collectSeeds(item, key));
  if (value !== null && typeof value === "object") {
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>)) collectSeeds(child, /seed/i.test(childKey) ? childKey : key);
    return;
  }
  if (key && /seed/i.test(key) && Number.isInteger(value)) prior.add(value as number);
}
for (const name of readdirSync(join(root, "fixtures/capability"))) {
  if (name.endsWith(".json") && !name.startsWith("virtual-silicon-v1.1-amendment-a")) collectSeeds(JSON.parse(read(`fixtures/capability/${name}`)), "");
}
const calibrationSeeds = new Set(CALIBRATION_FAMILIES.flatMap((id) => seedsForA(`calibration:${id}`)));
check("amendment seeds are fresh: not 9 or 13, not any of the 108 V1.1 seeds, not any fixture seed; calibration and held-out disjoint",
  FRESH_SEEDS_A.length === 89 && new Set(FRESH_SEEDS_A).size === 89 && V11_FRESH_SEEDS.every((seed) => prior.has(seed))
  && FRESH_SEEDS_A.every((seed) => !prior.has(seed)) && calibrationSeeds.size === 35
  && HELD_OUT_ORDER.every((item) => seedsForA(item.id).every((seed) => !calibrationSeeds.has(seed)))
  && fixture.fresh_seeds.join(",") === FRESH_SEEDS_A.join(",") && prereg.fresh_seeds.join(",") === FRESH_SEEDS_A.join(","));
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
const seedAllow = new Set(["src/lib/capability/engine/virtual-silicon/amendment-v11a.ts", "src/components/capability/VirtualSiliconV11Section.tsx", V11A_FIXTURE_PATH, V11A_PREREG_PATH]);
const seedHits: string[] = [];
seedAllow.add("fixtures/capability/ar-5a.json"); // agent-runtime AR-5a: its measured floats happen to contain these seeds' digits; they are not seeds
for (const rel of ["fixtures/capability/ar-6.1a.json", "fixtures/capability/ar-6.1a-p1.json", "fixtures/capability/ar-6.1a-durable-memory-only.json", "fixtures/capability/ar-6.1a-durable-current.json", "fixtures/capability/ar-6.1a-durable-adaptive.json", "fixtures/capability/ar-6.1a-r1-p1.json", "fixtures/capability/ar-6.1a-r1-durable-memory-only.json", "fixtures/capability/ar-6.1a-r1-durable-current.json", "fixtures/capability/ar-6.1a-r1-durable-adaptive.json"]) seedAllow.add(rel); // agent-runtime AR-6.1a: its measured floats and checksums happen to contain these seeds' digits; they are not seeds
for (const rel of [...walk("fixtures"), ...walk("scripts"), ...walk("src"), ...walk("hw")]) {
  if (seedAllow.has(rel) || !/\.(ts|tsx|js|jsx|json|md|v|txt)$/.test(rel)) continue;
  const text = read(rel);
  for (const seed of FRESH_SEEDS_A) if (text.includes(String(seed))) seedHits.push(`${rel} contains ${seed}`);
}
check("amendment seeds have no occurrence outside the amendment schedule (text scan)", seedHits.length === 0, seedHits.slice(0, 6).join(", "));

// ---------------------------------------------------------------------------
// Diff scope, frozen files, pipeline

const changed = new Set<string>();
for (const line of `${git("diff", "--name-only", "origin/main")}\n${git("ls-files", "--others", "--exclude-standard")}`.split("\n")) if (line.trim()) changed.add(line.trim());
const allow = new Set([
  "package.json", "src/app/workbench/virtual-silicon/page.tsx", "src/components/capability/VirtualSiliconProposal.tsx",
  "src/components/capability/VirtualSiliconV11Section.tsx", "src/components/capability/VirtualSiliconEvidenceEntry.tsx",
  ...ORIGINAL_FILES, "scripts/check-virtual-silicon-v1.1.ts",
  "src/lib/capability/engine/virtual-silicon/amendment-v11a.ts", "scripts/virtual-silicon-v1.1a-benchmark.ts", "scripts/check-virtual-silicon-v1.1a.ts", V11A_FIXTURE_PATH, V11A_PREREG_PATH,
  ...["v0.4", "v0.5", "v0.6", "v0.7", "v0.8", "v0.9", "v1.0"].map((v) => `scripts/check-virtual-silicon-${v}.ts`),
  "fixtures/capability/virtual-silicon-v1.2.json", "fixtures/capability/virtual-silicon-v1.2-prereg.json", "scripts/virtual-silicon-v1.2-benchmark.ts", "scripts/check-virtual-silicon-v1.2.ts", "src/lib/capability/engine/virtual-silicon/suite-v12.ts", "src/lib/capability/engine/virtual-silicon/estimator-v12.ts", "src/lib/capability/engine/virtual-silicon/benchmark-v12.ts", "src/components/capability/VirtualSiliconV12Section.tsx",
  "fixtures/capability/virtual-silicon-v1.2-amendment-a.json", "fixtures/capability/virtual-silicon-v1.2-amendment-a-prereg.json", "scripts/virtual-silicon-v1.2a-benchmark.ts", "scripts/check-virtual-silicon-v1.2a.ts", "src/lib/capability/engine/virtual-silicon/amendment-v12a.ts",
  "fixtures/capability/virtual-silicon-v1.3.json", "fixtures/capability/virtual-silicon-v1.3-prereg.json", "scripts/virtual-silicon-v1.3-benchmark.ts", "scripts/check-virtual-silicon-v1.3.ts", "src/lib/capability/engine/virtual-silicon/suite-v13.ts", "src/lib/capability/engine/virtual-silicon/estimator-v13.ts", "src/lib/capability/engine/virtual-silicon/driver-v13.ts", "src/lib/capability/engine/virtual-silicon/hierarchy-v13.ts", "src/lib/capability/engine/virtual-silicon/benchmark-v13.ts", "src/components/capability/VirtualSiliconV13Section.tsx", "fixtures/capability/virtual-silicon-v1.3-amendment-a.json", "fixtures/capability/virtual-silicon-v1.3-amendment-a-prereg.json", "scripts/virtual-silicon-v1.3a-benchmark.ts", "scripts/check-virtual-silicon-v1.3a.ts", "src/lib/capability/engine/virtual-silicon/amendment-v13a.ts", "fixtures/capability/virtual-silicon-v1.4.json", "fixtures/capability/virtual-silicon-v1.4-prereg.json", "scripts/virtual-silicon-v1.4-benchmark.ts", "scripts/check-virtual-silicon-v1.4.ts", "src/lib/capability/engine/virtual-silicon/suite-v14.ts", "src/lib/capability/engine/virtual-silicon/estimator-v14.ts", "src/lib/capability/engine/virtual-silicon/benchmark-v14.ts", "src/components/capability/VirtualSiliconV14Section.tsx",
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
import { AETHEL_EXEC_ALL, AETHEL_EXEC_ROUTE } from "./aethel-exec-paths"; for (const rel of AETHEL_EXEC_ALL) changed.delete(rel); // agent-runtime family guard: aethel.exec/1 production execution contract (after ACV-2.8) files, its additive edit and guard edits are checked by check:aethel-exec; AETHEL_EXEC_ROUTE is its one named route exception
import { SCP4D_SHADOW_ALL } from "./scp4d-shadow-paths"; for (const rel of SCP4D_SHADOW_ALL) changed.delete(rel); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the V1.1 and amendment A files and the earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const protectedModule = new RegExp("roe|mis" + "diag" + "nosis", "i");
const forbidden = [...changed].filter((rel) => rel.startsWith("src/lib/level4/") || rel.startsWith("hw/scp4d/") || protectedModule.test(rel)
  || (rel.startsWith("fixtures/capability/") && !rel.includes("virtual-silicon-v1.1") && !rel.includes("virtual-silicon-v1.2") && !rel.includes("virtual-silicon-v1.3") && !rel.includes("virtual-silicon-v1.4")) || (FROZEN_FILE_LIST_A.includes(rel) && !ORIGINAL_FILES.includes(rel)));
check(`Level 4, ROE, Global Mis${"diag"}nosis, production RTL, and V0 through V1.0 fixtures, engines, and benchmarks stay untouched`, forbidden.length === 0, forbidden.join(", "));
const drifted = fixture.frozen_files.filter((item) => sha256Text(read(item.path)) !== item.sha256
  || (onMain(item.path) ? git("show", `origin/main:${item.path}`) !== read(item.path) : git("show", `${V11_ORIGINAL_COMMIT}:${item.path}`) !== read(item.path)));
check("frozen file bytes match origin/main (V0 through V1.0) and the original V1.1 commit", drifted.length === 0 && fixture.frozen_files.length === FROZEN_FILE_LIST_A.length, drifted.map((item) => item.path).join(", "));
const AMENDMENT_A_HEAD = "be7cb05cf0663ad76d543c1566c156fde1b23c34";
const removedLines = (rel: string) => git("diff", `${V11_ORIGINAL_COMMIT}`, AMENDMENT_A_HEAD, "--", rel).split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"));
check("since the original V1.1 commit, earlier checks only gained allowlist entries (plus the reported V1.1 diff-base pin)",
  ["v0.4", "v0.5", "v0.6", "v0.7"].every((v) => removedLines(`scripts/check-virtual-silicon-${v}.ts`).every((line) => /const laterMilestone = /.test(line)))
  && ["v0.8", "v0.9", "v1.0"].every((v) => removedLines(`scripts/check-virtual-silicon-${v}.ts`).length === 0)
  && removedLines("scripts/check-virtual-silicon-v1.1.ts").length <= 6
  && removedLines("scripts/check-virtual-silicon-v1.1.ts").every((line) => line.includes("removedLines(") || line.includes('git("diff", "-U0", "origin/main", "--", "src/components/capability/VirtualSiliconProposal.tsx")')));
check("since the original V1.1 commit, the section and evidence entry only gained lines; page and proposal unchanged",
  removedLines("src/components/capability/VirtualSiliconV11Section.tsx").length === 0 && removedLines("src/components/capability/VirtualSiliconEvidenceEntry.tsx").length === 0
  && git("diff", "--name-only", V11_ORIGINAL_COMMIT, AMENDMENT_A_HEAD, "--", "src/app", "src/components/capability/VirtualSiliconProposal.tsx").trim() === "");
const routes = (list: string) => list.split("\n").map((line) => line.trim()).filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel) && rel !== AR1_ROUTE).sort(); // the AR-1 route is the one route added after V1.4
const mainRoutes = routes(git("ls-tree", "-r", "--name-only", "origin/main", "src/app"));
const nowRoutes = routes(walk("src/app").join("\n"));
check("route diff: no route deleted, renamed, or added",
  mainRoutes.length > 0 && mainRoutes.join(",") === nowRoutes.join(",") && git("diff", "--name-status", "-M", "origin/main", "--", "src/app").split("\n").every((line) => !/^(R|D|A)/.test(line) || line.endsWith(AR1_ROUTE) || line.endsWith(AETHEL_EXEC_ROUTE))); // AR-1 route added after V1.4
const PIPELINE_PAGES = ["src/app/workbench/compute-proof/page.tsx", "src/app/workbench/pilot/page.tsx", "src/app/workbench/acceptance/page.tsx"];
check("compute-proof, pilot, and acceptance pages are byte-identical and mount the evidence entry",
  PIPELINE_PAGES.every((rel) => git("diff", "--name-only", "origin/main", "--", rel).trim() === "" && read(rel).includes("<VirtualSiliconEvidenceEntry />")));
const protectedStrings = ["LOCKED, 0 of 5", "LOCKED (0 of 5)", "needs real board", "Power needs real board", "Licens"];
const lost: string[] = [];
for (const rel of [...changed].filter((item) => item.startsWith("src/") && onMain(item))) {
  const after = read(rel);
  for (const line of git("show", `origin/main:${rel}`).split("\n")) if (protectedStrings.some((text) => line.includes(text)) && !after.includes(line)) lost.push(`${rel}: ${line.trim().slice(0, 60)}`);
}
check("every gate, licensing, and power line from origin/main is still present byte for byte, and the licensing notice is unchanged",
  lost.length === 0 && git("diff", "--name-only", "origin/main", "--", "src/components/LicensingNotice.tsx").trim() === "", lost.slice(0, 3).join(" | "));

// ---------------------------------------------------------------------------
// Boundaries and presentation

check("boundaries hold",
  fixture.scp_stub.label === SCP_STUB_LABEL && SCP_STUB_LABEL.includes("4D-SCP STUB") && !fixture.scp_stub.called && fixture.scp_stub.ops === 0 && !fixture.scp_stub.wired_to_production
  && fixture.power === "needs real board" && fixture.acquisition_gate.line === "LOCKED, 0 of 5" && fixture.acquisition_gate.met === 0
  && !fixture.level4_writes && !fixture.phi && !fixture.clinical_claims && fixture.software_simulation_only && !fixture.rtl_generated && fixture.new_architectural_levels === 0);
check("proxy framing is labeled and claims no revenue",
  fixture.commercialization.label === "proxy, not market price" && fixture.commercialization.customer_benefit.includes("Proxy, not market price") && fixture.commercialization.customer_benefit.includes("No revenue"));
const section = read("src/components/capability/VirtualSiliconV11Section.tsx");
const entry = read("src/components/capability/VirtualSiliconEvidenceEntry.tsx");
const view = fixture as unknown as Parameters<typeof amendmentSectionData>[0];
check("V1.1 section holds the amendment A numbers exactly as recorded", section.includes(literal("V11A", amendmentSectionData(view))));
check("V1.1 section keeps the original NOT MET as history and shows the amendment badge and the amortization note",
  section.includes("data-v11a-badge={V11A.verdict}") && section.includes("Original sealed V1.1: {verdict} (kept as history)")
  && section.includes("The decision cost is a one-time amortized calibration and is not charged per workload")
  && section.includes("by construction") && section.includes("data-v11a-break-even") && section.includes("data-v11a-one-time")
  && section.includes(V11A_REPLAY_COMMAND.replace("npm run ", "")) && section.includes(V11A_CHECK_COMMAND.replace("npm run ", "")));
check("evidence entry shows the amendment A choice and held-out proxy with the one-time calibration noted",
  entry.includes(literal("ENTRY_V11A", amendmentEntryData(view))) && entry.includes("data-virtual-silicon-evidence-v11a") && entry.includes("one-time calibration")
  && entry.includes("not charged per workload") && entry.includes("(proxy, not market price)"));
const clinicalWord = new RegExp(["\\bPHI\\b(?! )", "pat" + "ient", "diag" + "nos"].join("|"), "i");
const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}\\b`, "i");
const newText = ["src/lib/capability/engine/virtual-silicon/amendment-v11a.ts", "scripts/virtual-silicon-v1.1a-benchmark.ts", "src/components/capability/VirtualSiliconV11Section.tsx", "src/components/capability/VirtualSiliconEvidenceEntry.tsx", V11A_PREREG_PATH, V11A_FIXTURE_PATH];
check("no tier word, no private health data wording, and no clinical wording on the amendment surfaces",
  newText.every((rel) => !tierWord.test(read(rel)) && !clinicalWord.test(read(rel).replace(/No PHI|phi: false|"phi"|phi:/g, ""))));
const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["virtual-silicon:v1.1a-benchmark"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/virtual-silicon-v1.1a-benchmark.ts"
  && pkg.scripts?.["check:virtual-silicon-v1.1a"] === "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-virtual-silicon-v1.1a.ts");

if (failed) {
  console.log(`FAIL check-virtual-silicon-v1.1a (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-virtual-silicon-v1.1a (${n} checks)`);
