/**
 * AIR-2A evaluation (AIR-2's evaluation, unchanged in every threshold and formula; G2 additionally requires every
 * TRANSFER's strategy to equal K's re-derived choice). AIR-2 evaluation: J per arm in each environment (all costs), the dev-selected Environment B baseline, the paired
 * bootstrap, the transfer's own value against the no-transfer control, Environment A's numbers on the same instances,
 * the noise rule per environment, G1-G5 and the verdict. Pure function of the raw process outputs; the check recomputes it.
 */
import { splitmix32 } from "../agent-runtime/kernels-ar5";
import type { PhasesAR5 } from "../agent-runtime/dispatch-ar5";
import type { JobParamsAR5 } from "../agent-runtime/kernels-ar5";
import { BOOTSTRAP_RESAMPLES_AIR2A, BOOTSTRAP_SEEDS_AIR2A, FIXED_STRATEGIES_AIR2A, MIN_RELATIVE_MARGIN_AIR2A, isUnseenSpecAIR2A } from "./protocol-air2a";
import { backendOfAIR2A, costOfPhasesAIR2A, type EnvIdAIR2A } from "./backend-air2a";
import { decideTransferAIR2A, type EnvKeyAIR2A, type RunningAdapterAIR2A, type SourceImportAIR2A } from "./transfer-air2a";
import type { RoundAIR2A, TrialAIR2A } from "./runtime-air2a";

export type GateStatusAIR2A = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
export type ProbeAIR2A = { readonly id: string; readonly gate: "G2" | "G3" | "R"; readonly expect: string; readonly observed: string; readonly pass: boolean };
export type EnvEvidenceAIR2A = { readonly cpusAllowedList: string; readonly availableParallelism: number };

export type P1RawAIR2A = { trials: TrialAIR2A[]; rounds: RoundAIR2A[]; contracts: Record<string, string>; envStart: EnvEvidenceAIR2A; envEnd: EnvEvidenceAIR2A; import: { ns: number; cost: number; digest: string; accepted: boolean; [k: string]: unknown }; freeze: { ns: number; cost: number; tableNs: number; tableCost: number; knowledgeSha256: string; transferTableSha256: string; modelSha256: string; defaultStrategy: string; devJ: Record<string, number | null>; [k: string]: unknown } };
export type P2BRawAIR2A = { trials: TrialAIR2A[]; rounds: RoundAIR2A[]; contracts: Record<string, string>; envStart: EnvEvidenceAIR2A; envEnd: EnvEvidenceAIR2A; envKey: EnvKeyAIR2A; running: RunningAdapterAIR2A; load: { ns: number; cost: number; accepted: boolean; knowledgeSha256: string | null; transferTableSha256: string | null; modelSha256: string | null; storedModelSha256: string | null; defaultStrategy: string }; finalWrite: { ns: number; cost: number }; storedImport: SourceImportAIR2A | null; tables: { transferSha256: string; coldSha256: string; transferMatchesStored: boolean; coldMatchesP1: boolean }; mismatches: string[]; journal: { ok: boolean; lines: number; records: number; head: string; expectedHead: string }; probes: ProbeAIR2A[]; probeTrials: TrialAIR2A[]; revokedDuringHeld: string[] };
export type P2ARawAIR2A = { trials: TrialAIR2A[]; rounds: RoundAIR2A[]; contracts: Record<string, string>; envStart: EnvEvidenceAIR2A; envEnd: EnvEvidenceAIR2A; load: { ns: number; cost: number; accepted: boolean; knowledgeSha256: string | null; [k: string]: unknown }; journal: { ok: boolean; lines: number; records: number; head: string; expectedHead: string } };
export type P3RawAIR2A = { identicalLoads: boolean; loads: { accepted: boolean; knowledgeSha256: string | null; transferSha256: string | null; coldSha256: string | null; reimportDigest: string | null; storedImportDigest: string | null }[] };

const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);
const mean = (xs: readonly number[]) => (xs.length ? sum(xs) / xs.length : 0);
const pct = (sorted: readonly number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))]!;

type ArmTotals = { arm: string; execution: number; planning: number; verification: number; memory: number; learning: number; exploration: number; transfer: number; total: number; nVerified: number; nOutcomes: number; J: number | null; wallSeconds: number; coreSeconds: number; throughput: number | null; coreSecondsPerVerified: number | null };

function totals(arm: string, trials: readonly TrialAIR2A[], shared: { memory: number; learning: number; transfer: number }): ArmTotals {
  const execution = sum(trials.map((t) => t.costs.execution));
  const planning = sum(trials.map((t) => t.costs.planning));
  const verification = sum(trials.map((t) => t.costs.verification));
  const memory = sum(trials.map((t) => t.costs.memory)) + shared.memory;
  const total = execution + planning + verification + memory + shared.learning + shared.transfer;
  const nVerified = trials.filter((t) => t.verified).length;
  const wallSeconds = sum(trials.map((t) => t.wall));
  const coreSeconds = sum(trials.map((t) => t.coreSeconds));
  return { arm, execution, planning, verification, memory, learning: shared.learning, exploration: 0, transfer: shared.transfer, total, nVerified, nOutcomes: trials.length, J: nVerified ? total / nVerified : null, wallSeconds, coreSeconds, throughput: wallSeconds > 0 ? nVerified / wallSeconds : null, coreSecondsPerVerified: nVerified ? coreSeconds / nVerified : null };
}

/** Paired bootstrap over instances. cost[arm][i], ver[arm][i], shared[arm]. stat(J by arm) -> number. */
function bootstrap(arms: readonly string[], cost: Record<string, number[]>, ver: Record<string, number[]>, shared: Record<string, number>, stat: (j: Record<string, number>) => number, seed: number) {
  const n = cost[arms[0]!]!.length;
  const next = splitmix32(seed);
  const out: number[] = [];
  for (let b = 0; b < BOOTSTRAP_RESAMPLES_AIR2A; b += 1) {
    const c: Record<string, number> = {}; const v: Record<string, number> = {};
    for (const a of arms) { c[a] = 0; v[a] = 0; }
    for (let k = 0; k < n; k += 1) { const i = next() % n; for (const a of arms) { c[a]! += cost[a]![i]!; v[a]! += ver[a]![i]!; } }
    const j: Record<string, number> = {};
    for (const a of arms) j[a] = v[a]! > 0 ? (c[a]! + shared[a]!) / v[a]! : Number.POSITIVE_INFINITY;
    out.push(stat(j));
  }
  out.sort((x, y) => x - y);
  return { ci: [pct(out, 0.025), pct(out, 0.975)] as [number, number], resamples: out.length, seed };
}

function noise(rounds: readonly RoundAIR2A[]) {
  const m = rounds.filter((r) => r.stage === "measured").map((r) => r.foreignCores);
  const meanF = mean(m); const maxF = m.length ? Math.max(...m) : 0;
  return { rounds: m.length, mean: meanF, max: maxF, pass: m.length > 0 && meanF <= 1.0 && maxF <= 2.0 };
}

export function evaluateAIR2A(input: { p1: P1RawAIR2A; p2b: P2BRawAIR2A; p2a: P2ARawAIR2A; p3: P3RawAIR2A; heldJobIds: readonly string[]; devJobIds: readonly string[]; heldParams: Record<string, JobParamsAR5>; air1aAcquisitionCost: number; durableProbesPass: boolean }) {
  const { p1, p2b, p2a, p3 } = input;
  const B = backendOfAIR2A("B");
  // ---------------- Environment B development: baseline selection and the control's C_learning
  const devMeasured = p1.trials.filter((t) => t.stage === "measured");
  const devPersists = sum(p1.rounds.filter((r) => r.stage === "measured").map((r) => r.persist?.cost ?? 0));
  const devArms: Record<string, ArmTotals> = {};
  for (const a of FIXED_STRATEGIES_AIR2A) devArms[a] = totals(a, devMeasured.filter((t) => t.arm === a), { memory: 0, learning: 0, transfer: 0 });
  devArms.cold = totals("cold", devMeasured.filter((t) => t.arm === "cold"), { memory: devPersists, learning: 0, transfer: 0 });
  let baseline: string = FIXED_STRATEGIES_AIR2A[0];
  for (const a of FIXED_STRATEGIES_AIR2A) if ((devArms[a]!.J ?? Infinity) < (devArms[baseline]!.J ?? Infinity)) baseline = a;
  const lowestFixedDevTotal = Math.min(...FIXED_STRATEGIES_AIR2A.map((a) => devArms[a]!.total));
  const coldLearning = Math.max(0, devArms.cold!.total - lowestFixedDevTotal);

  // ---------------- Environment B held-out
  const heldB = p2b.trials.filter((t) => t.stage === "measured" && t.segment === "held-out");
  const instances = [...new Set(heldB.map((t) => t.instance))].sort();
  const persistB = sum(p2b.rounds.filter((r) => r.stage === "measured").map((r) => r.persist?.cost ?? 0));
  const sharedMemoryB = p1.freeze.cost + p2b.load.cost + persistB + p2b.finalWrite.cost;
  const transferCost = p1.import.cost + p1.freeze.tableCost;
  const sharedB: Record<string, { memory: number; learning: number; transfer: number }> = { transfer: { memory: sharedMemoryB, learning: 0, transfer: transferCost }, cold: { memory: sharedMemoryB, learning: coldLearning, transfer: 0 } };
  for (const a of FIXED_STRATEGIES_AIR2A) sharedB[a] = { memory: 0, learning: 0, transfer: 0 };
  const armsB = ["transfer", "cold", ...FIXED_STRATEGIES_AIR2A];
  const byArmB: Record<string, ArmTotals> = {};
  const costB: Record<string, number[]> = {}; const verB: Record<string, number[]> = {}; const sharedTotB: Record<string, number> = {};
  let complete = true;
  for (const a of armsB) {
    const ts = heldB.filter((t) => t.arm === a);
    const m = new Map(ts.map((t) => [t.instance, t]));
    if (m.size !== instances.length || ts.length !== instances.length) complete = false;
    costB[a] = instances.map((i) => m.get(i)?.cost ?? 0);
    verB[a] = instances.map((i) => (m.get(i)?.verified ? 1 : 0));
    byArmB[a] = totals(a, ts, sharedB[a]!);
    sharedTotB[a] = sharedB[a]!.memory + sharedB[a]!.learning + sharedB[a]!.transfer;
  }
  const jT = byArmB.transfer!.J ?? Infinity;
  const jBase = byArmB[baseline]!.J ?? Infinity;
  const deltaJ = jBase - jT;
  const relative = deltaJ / jBase;
  const primary = bootstrap(armsB, costB, verB, sharedTotB, (j) => j[baseline]! - j.transfer!, BOOTSTRAP_SEEDS_AIR2A[0]!);
  let strongest: string = FIXED_STRATEGIES_AIR2A[0];
  for (const a of FIXED_STRATEGIES_AIR2A) if ((byArmB[a]!.J ?? Infinity) < (byArmB[strongest]!.J ?? Infinity)) strongest = a;
  const strongestBoot = bootstrap(armsB, costB, verB, sharedTotB, (j) => Math.min(...FIXED_STRATEGIES_AIR2A.map((a) => j[a]!)) - j.transfer!, BOOTSTRAP_SEEDS_AIR2A[1]!);
  const control = bootstrap(armsB, costB, verB, sharedTotB, (j) => j.cold! - j.transfer!, BOOTSTRAP_SEEDS_AIR2A[2]!);
  const fixedBeatingTransfer = FIXED_STRATEGIES_AIR2A.filter((a) => (byArmB[a]!.J ?? Infinity) < jT);

  // ---------------- Environment A held-out (descriptive; same instances)
  const heldA = p2a.trials.filter((t) => t.stage === "measured" && t.segment === "held-out");
  const instancesA = [...new Set(heldA.map((t) => t.instance))].sort();
  const persistA = sum(p2a.rounds.filter((r) => r.stage === "measured").map((r) => r.persist?.cost ?? 0));
  const armsA = ["air1a", ...FIXED_STRATEGIES_AIR2A];
  const byArmA: Record<string, ArmTotals> = {};
  const costA: Record<string, number[]> = {}; const verA: Record<string, number[]> = {}; const sharedTotA: Record<string, number> = {};
  for (const a of armsA) {
    const ts = heldA.filter((t) => t.arm === a);
    const m = new Map(ts.map((t) => [t.instance, t]));
    if (m.size !== instancesA.length) complete = false;
    const sh = a === "air1a" ? { memory: p2a.load.cost + persistA, learning: 0, transfer: 0 } : { memory: 0, learning: 0, transfer: 0 };
    costA[a] = instancesA.map((i) => m.get(i)?.cost ?? 0);
    verA[a] = instancesA.map((i) => (m.get(i)?.verified ? 1 : 0));
    byArmA[a] = totals(a, ts, sh);
    sharedTotA[a] = sh.memory;
  }
  let strongestA: string = FIXED_STRATEGIES_AIR2A[0];
  for (const a of FIXED_STRATEGIES_AIR2A) if ((byArmA[a]!.J ?? Infinity) < (byArmA[strongestA]!.J ?? Infinity)) strongestA = a;
  const envA = { arms: byArmA, strongestFixed: strongestA, deltaJVsStrongest: (byArmA[strongestA]!.J ?? 0) - (byArmA.air1a!.J ?? 0), deltaJVsInline: (byArmA.inline!.J ?? 0) - (byArmA.air1a!.J ?? 0), ciVsStrongest: bootstrap(armsA, costA, verA, sharedTotA, (j) => Math.min(...FIXED_STRATEGIES_AIR2A.map((a) => j[a]!)) - j.air1a!, BOOTSTRAP_SEEDS_AIR2A[3]!).ci, instances: instancesA.length, note: "descriptive: AIR-1A's runtime with AIR-1A's knowledge on AIR-2A's held-out instances in Environment A; no verdict" };

  // ---------------- Per job (B and A)
  const perJob: Record<string, { cell: string | null; transferAction: string; transferStrategy: string; transferWorkers: number; coldAction: string; coldStrategy: string; bestFixedB: string; bestFixedA: string; air1aStrategy: string; meanCostB: Record<string, number>; meanCostA: Record<string, number> }> = {};
  for (const job of input.heldJobIds) {
    const tb = heldB.filter((t) => t.job === job); const ta = heldA.filter((t) => t.job === job);
    const mB: Record<string, number> = {}; const mA: Record<string, number> = {};
    for (const a of armsB) mB[a] = mean(tb.filter((t) => t.arm === a).map((t) => t.cost));
    for (const a of armsA) mA[a] = mean(ta.filter((t) => t.arm === a).map((t) => t.cost));
    const tr = tb.find((t) => t.arm === "transfer"); const co = tb.find((t) => t.arm === "cold"); const ai = ta.find((t) => t.arm === "air1a");
    let bb: string = FIXED_STRATEGIES_AIR2A[0]; let ba: string = FIXED_STRATEGIES_AIR2A[0];
    for (const a of FIXED_STRATEGIES_AIR2A) { if (mB[a]! < mB[bb]!) bb = a; if (mA[a]! < mA[ba]!) ba = a; }
    perJob[job] = { cell: tr?.decision?.cellKey ?? null, transferAction: tr?.decision?.action ?? "?", transferStrategy: tr?.strategy ?? "?", transferWorkers: tr?.workers ?? -1, coldAction: co?.decision?.action ?? "?", coldStrategy: co?.strategy ?? "?", bestFixedB: bb, bestFixedA: ba, air1aStrategy: ai?.strategy ?? "?", meanCostB: mB, meanCostA: mA };
  }

  // ---------------- Gates
  const allTrials = [...p1.trials, ...p2b.trials, ...p2a.trials];
  // G1
  const heldKeysB = Object.keys(p2b.contracts).sort(); const heldKeysA = Object.keys(p2a.contracts).sort();
  const contractMismatches = heldKeysB.filter((k) => p2a.contracts[k] !== p2b.contracts[k]);
  const adaptiveContractsOk = allTrials.filter((t) => ["transfer", "cold", "air1a"].includes(t.arm)).every((t) => t.contractSha256 !== null && t.contractSha256 === (t.proc === "p1" ? p1.contracts : t.proc === "p2b" ? p2b.contracts : p2a.contracts)[t.instance]);
  const g1Ok = heldKeysB.length > 0 && heldKeysB.length === heldKeysA.length && contractMismatches.length === 0 && Object.keys(p1.contracts).length === (input.devJobIds.length * (new Set(p1.rounds.map((r) => r.round)).size)) && adaptiveContractsOk;
  const G1: GateStatusAIR2A = g1Ok ? "MET" : "NOT MET";
  // G2
  const heldTransfer = p2b.trials.filter((t) => t.arm === "transfer" && t.segment === "held-out");
  const B0 = backendOfAIR2A("B");
  const rederived = new Map(Object.entries(input.heldParams).map(([job, p]) => [job, decideTransferAIR2A(p, p2b.storedImport, p2b.running, { backend: B0, env: p2b.envKey }, p2b.load.defaultStrategy, new Set())]));
  let rederiveMismatch = 0; let calibratedN = 0; let transferN = 0; let refuseN = 0; let reuseN = 0; let condViolations = 0;
  for (const t of heldTransfer) {
    const d = t.decision!;
    const r = rederived.get(t.job);
    if (!r || r.action !== d.action || r.strategy !== t.strategy) rederiveMismatch += 1;
    if (d.action === "TRANSFER") { transferN += 1; if (!r || !Object.values(r.conditions).every((c) => c === true) || r.K !== true || r.strategy !== t.strategy) condViolations += 1; if (r?.calibration?.changed) calibratedN += 1; }
    else if (d.action === "REFUSE") { refuseN += 1; if (t.strategy !== p2b.load.defaultStrategy) condViolations += 1; }
    else reuseN += 1;
  }
  const g2Probes = p2b.probes.filter((p) => p.gate === "G2");
  const g2ProbesPass = g2Probes.length > 0 && g2Probes.every((p) => p.pass);
  const g2Rederive = p2b.tables.transferMatchesStored && p2b.mismatches.length === 0 && rederiveMismatch === 0 && condViolations === 0 && reuseN === 0;
  const G2: GateStatusAIR2A = !g2Rederive || !g2ProbesPass ? "NOT MET" : transferN === 0 || refuseN === 0 ? "INSUFFICIENT_EVIDENCE" : "MET";
  // G3
  const nonProbe = allTrials;
  const unverified = nonProbe.filter((t) => !t.verified || !t.ok);
  const g3Probes = p2b.probes.filter((p) => p.gate === "G3");
  const G3: GateStatusAIR2A = unverified.length === 0 && g3Probes.every((p) => p.pass) ? "MET" : "NOT MET";
  // G4
  const envOk = (e: EnvEvidenceAIR2A, env: EnvIdAIR2A) => { const b = backendOfAIR2A(env); return e.cpusAllowedList === b.affinity && e.availableParallelism === b.cpus; };
  const bTrials = [...p1.trials, ...p2b.trials];
  const allowedB = new Set(["inline", "w1", "w4", "w8"].map((s) => B.allocationOf(s)!.workers));
  const allowedA = new Set(["inline", "w1", "w4", "w8"].map((s) => backendOfAIR2A("A").allocationOf(s)!.workers));
  const costRecompute = (t: TrialAIR2A) => Math.abs(costOfPhasesAIR2A(backendOfAIR2A(t.env), t.phases as PhasesAR5, t.held) - t.cost) <= 1e-9 * Math.max(1, t.cost);
  const workersOk = (t: TrialAIR2A, allowed: Set<number>) => allowed.has(t.workers) && (t.workers === 0 ? t.workerParts === 1 : t.workerParts === t.workers);
  const g4Checks = {
    envB: envOk(p1.envStart, "B") && envOk(p1.envEnd, "B") && envOk(p2b.envStart, "B") && envOk(p2b.envEnd, "B"),
    envA: envOk(p2a.envStart, "A") && envOk(p2a.envEnd, "A"),
    bTrialsInB: bTrials.every((t) => t.env === "B" && t.backend === B.id && (t.proc === "p1" || t.proc === "p2b")),
    aTrialsInA: p2a.trials.every((t) => t.env === "A" && t.proc === "p2a"),
    workersB: bTrials.every((t) => workersOk(t, allowedB)), workersA: p2a.trials.every((t) => workersOk(t, allowedA)),
    observedWorkersB: [...new Set(bTrials.map((t) => t.workers))].sort((x, y) => x - y), observedWorkersA: [...new Set(p2a.trials.map((t) => t.workers))].sort((x, y) => x - y),
    costsRecompute: allTrials.every(costRecompute),
  };
  const G4: GateStatusAIR2A = g4Checks.envB && g4Checks.envA && g4Checks.bTrialsInB && g4Checks.aTrialsInA && g4Checks.workersB && g4Checks.workersA && g4Checks.costsRecompute ? "MET" : "NOT MET";
  // Reliability
  const p3ok = p3.identicalLoads && p3.loads.length === 2 && p3.loads.every((l) => l.accepted && l.knowledgeSha256 === p1.freeze.knowledgeSha256 && l.transferSha256 === p2b.tables.transferSha256 && l.coldSha256 === p2b.tables.coldSha256 && l.reimportDigest !== null && l.reimportDigest === l.storedImportDigest);
  const reliability = {
    restartOk: p2b.load.accepted && p2b.load.knowledgeSha256 === p1.freeze.knowledgeSha256 && p2b.load.transferTableSha256 === p1.freeze.transferTableSha256,
    modelOk: p2b.load.modelSha256 !== null && p2b.load.modelSha256 === p2b.load.storedModelSha256 && p2b.load.modelSha256 === p1.freeze.modelSha256,
    decisionsRederive: p2b.mismatches.length === 0 && p2b.tables.transferMatchesStored && p2b.tables.coldMatchesP1,
    reproduced: p3ok,
    journals: p2b.journal.ok && p2b.journal.head === p2b.journal.expectedHead && p2a.journal.ok && p2a.journal.head === p2a.journal.expectedHead,
    durableProbes: input.durableProbesPass && p2b.probes.filter((p) => p.gate === "R").every((p) => p.pass),
    importAccepted: p1.import.accepted && p2b.storedImport?.digest === p1.import.digest,
    baselineConsistent: baseline === p1.freeze.defaultStrategy && p2b.load.defaultStrategy === baseline,
  };
  const reliable = Object.values(reliability).every(Boolean);
  const noiseB = noise([...p1.rounds, ...p2b.rounds]);
  const noiseA = noise(p2a.rounds);
  const correctness = heldTransfer.filter((t) => t.stage === "measured").every((t) => t.verified);
  const ciPositive = primary.ci[0] > 0;
  const marginOk = relative >= MIN_RELATIVE_MARGIN_AIR2A;
  const gates = [G1, G2, G3, G4];
  let G5: GateStatusAIR2A; let reason: string;
  if (!correctness) { G5 = "NOT MET"; reason = "a transferred-arm held-out outcome failed verification"; }
  else if (primary.ci[1] <= 0) { G5 = "NOT MET"; reason = "CI upper bound <= 0"; }
  else if (gates.includes("NOT MET")) { G5 = "NOT MET"; reason = `G1-G4: ${gates.join(", ")}`; }
  else if (!complete) { G5 = "INSUFFICIENT_EVIDENCE"; reason = "a measured trial did not complete"; }
  else if (!noiseB.pass || !noiseA.pass) { G5 = "INSUFFICIENT_EVIDENCE"; reason = `noise rule failed (B ${noiseB.pass}, A ${noiseA.pass})`; }
  else if (!reliable) { G5 = "INSUFFICIENT_EVIDENCE"; reason = `reliability: ${JSON.stringify(reliability)}`; }
  else if (gates.includes("INSUFFICIENT_EVIDENCE")) { G5 = "INSUFFICIENT_EVIDENCE"; reason = `G1-G4: ${gates.join(", ")}`; }
  else if (!ciPositive) { G5 = "INSUFFICIENT_EVIDENCE"; reason = "the CI straddles zero"; }
  else if (deltaJ <= 0) { G5 = "NOT MET"; reason = "ΔJ <= 0"; }
  else if (!marginOk) { G5 = "NOT MET"; reason = `relative improvement ${(relative * 100).toFixed(2)}% < ${(MIN_RELATIVE_MARGIN_AIR2A * 100).toFixed(0)}%`; }
  else { G5 = "MET"; reason = "all declared conditions hold"; }
  const sensitivityJ = byArmB.transfer!.nVerified ? (byArmB.transfer!.total + input.air1aAcquisitionCost) / byArmB.transfer!.nVerified : null;
  const unseen = input.heldJobIds.filter(isUnseenSpecAIR2A);
  return {
    verdict: G5, reason, gates: { G1, G2, G3, G4, G5 },
    baseline, baselineRule: "lowest Environment B development J among inline, w1, w4, w8 (ties in that order)",
    development: { arms: devArms, persists: devPersists, coldLearning, lowestFixedDevTotal },
    envB: { arms: byArmB, instances: instances.length, jTransfer: jT, jBaseline: jBase, deltaJ, relative, ci: primary.ci, ciEntirelyPositive: ciPositive, marginOk, margin: MIN_RELATIVE_MARGIN_AIR2A, sharedMemory: sharedMemoryB, transferCost, importCost: p1.import.cost, tableCost: p1.freeze.tableCost },
    disclosure: { strongestHeldOut: strongest, deltaJ: (byArmB[strongest]!.J ?? 0) - jT, relative: ((byArmB[strongest]!.J ?? 0) - jT) / (byArmB[strongest]!.J ?? 1), ci: strongestBoot.ci, fixedArmsBeatingTransfer: fixedBeatingTransfer },
    transferValue: { jCold: byArmB.cold!.J, jTransfer: jT, deltaJ: (byArmB.cold!.J ?? 0) - jT, relative: ((byArmB.cold!.J ?? 0) - jT) / (byArmB.cold!.J ?? 1), ci: control.ci, ciEntirelyPositive: control.ci[0] > 0, note: "J(no-transfer control) − J(transfer); reported, no effect on the verdict" },
    sensitivity: { air1aAcquisitionCost: input.air1aAcquisitionCost, jTransferWithAcquisition: sensitivityJ, deltaJVsBaseline: sensitivityJ === null ? null : jBase - sensitivityJ, note: "adds AIR-1A's Environment A C_learning + C_exploration (Environment A price units) to the transferred arm; no verdict" },
    envA,
    perJob, unseenJobs: unseen,
    decisions: { transfer: transferN, refuse: refuseN, reuse: reuseN, calibratedChanged: calibratedN },
    g1: { heldInstances: heldKeysB.length, contractMismatches: contractMismatches.length, devContracts: Object.keys(p1.contracts).length, adaptiveContractsOk },
    g2: { rederive: g2Rederive, rederiveMismatch, condViolations, probes: g2Probes.length, probesPass: g2ProbesPass },
    g3: { trials: nonProbe.length, unverified: unverified.length, probes: g3Probes.length },
    g4: g4Checks,
    reliability, reliable, correctness, complete,
    noise: { B: noiseB, A: noiseA },
    probes: { total: p2b.probes.length, pass: p2b.probes.filter((p) => p.pass).length },
    bootstrap: { resamples: BOOTSTRAP_RESAMPLES_AIR2A, seeds: BOOTSTRAP_SEEDS_AIR2A },
  };
}
export type EvaluationAIR2A = ReturnType<typeof evaluateAIR2A>;

/** Independent re-derivation of every transferred-arm decision from the stored import (used by the check and P2-B). */
export function rederiveTransferAIR2A(jobParams: Record<string, JobParamsAR5>, imp: SourceImportAIR2A | null, running: RunningAdapterAIR2A, env: EnvKeyAIR2A, defaultStrategy: string) {
  const B = backendOfAIR2A("B");
  return Object.fromEntries(Object.entries(jobParams).map(([job, p]) => { const d = decideTransferAIR2A(p, imp, running, { backend: B, env }, defaultStrategy, new Set()); return [job, { action: d.action, strategy: d.strategy }]; }));
}
