/**
 * AIR-2 page view: a pure function of the committed AIR-2 fixtures (P2 evaluation, P1, preregistration) and the commit
 * pins / post-run notes. The generated data file is compared against this function by the AIR-2 check.
 */
import { AIR2_NAME, FIXED_STRATEGIES_AIR2, QUESTION_AIR2, SCOPE_AIR2 } from "./protocol-air2";
import type { EvaluationAIR2 } from "./evaluate-air2";
import { AIR2_P1_COMMIT, AIR2_P2_COMMIT, AIR2_SEAL_COMMIT, POST_RUN_NOTES_AIR2 } from "./commits-air2";

export const AIR2_VIEW_PATH = "src/components/capability/improvement-runtime-air2-data.ts";

type Arm = EvaluationAIR2["envB"]["arms"][string];
const r = (x: number | null | undefined, d = 6) => (x === null || x === undefined || !Number.isFinite(x) ? null : Number(x.toFixed(d)));
const arm = (a: Arm) => ({ arm: a.arm, J: r(a.J, 6), total: r(a.total, 4), execution: r(a.execution, 4), planning: r(a.planning, 4), verification: r(a.verification, 4), memory: r(a.memory, 4), learning: r(a.learning, 4), transfer: r(a.transfer, 6), nVerified: a.nVerified, nOutcomes: a.nOutcomes, throughput: r(a.throughput, 3), coreSecondsPerVerified: r(a.coreSecondsPerVerified, 4) });

type EnvFp = { sha256: string; fields: Record<string, unknown> };
export function viewAIR2(p2Text: string, p1Text: string, preregText: string) {
  const p2 = JSON.parse(p2Text) as { evaluation: EvaluationAIR2; p2b: { envFingerprint: EnvFp; probes: { id: string; gate: string; pass: boolean }[] }; p2a: { envFingerprint: EnvFp } };
  const p1 = JSON.parse(p1Text) as { inventory?: { cpu_model?: string; logical_cores?: number } };
  const pre = JSON.parse(preregText) as { preregistrationHash: string; environments: Record<"A" | "B", { backend: string; description: string; cpus: number; affinity: string; workers: Record<string, number> }>; held_out: { first_seed: number; last_seed: number; seed_count: number; unseen: string[] }; development: { first_seed: number; last_seed: number; seed_count: number } };
  const e = p2.evaluation;
  const fp = (x: EnvFp) => ({ sha256: x.sha256, cpusAllowedList: String(x.fields.cpusAllowedList ?? ""), availableParallelism: Number(x.fields.availableParallelism ?? 0), backend: String(x.fields.backend ?? ""), machineSha256: String(x.fields.machineSha256 ?? "") });
  return {
    name: AIR2_NAME,
    question: QUESTION_AIR2,
    verdict: e.verdict,
    reason: e.reason,
    gates: e.gates,
    preregistrationHash: pre.preregistrationHash,
    commits: { seal: AIR2_SEAL_COMMIT, p1: AIR2_P1_COMMIT, p2: AIR2_P2_COMMIT },
    environments: (["A", "B"] as const).map((k) => ({ env: k, backend: pre.environments[k].backend, description: pre.environments[k].description, cpus: pre.environments[k].cpus, affinity: pre.environments[k].affinity, workers: pre.environments[k].workers, fingerprint: fp(k === "A" ? p2.p2a.envFingerprint : p2.p2b.envFingerprint) })),
    seeds: { development: pre.development, heldOut: { first_seed: pre.held_out.first_seed, last_seed: pre.held_out.last_seed, seed_count: pre.held_out.seed_count } },
    baseline: e.baseline,
    envB: { instances: e.envB.instances, arms: Object.values(e.envB.arms).map(arm), jTransfer: r(e.envB.jTransfer), jBaseline: r(e.envB.jBaseline), deltaJ: r(e.envB.deltaJ), relativePct: r(e.envB.relative * 100, 2), ci: [r(e.envB.ci[0]), r(e.envB.ci[1])], ciEntirelyPositive: e.envB.ciEntirelyPositive, marginOk: e.envB.marginOk, marginPct: r(e.envB.margin * 100, 0), transferCost: r(e.envB.transferCost, 6), sharedMemory: r(e.envB.sharedMemory, 6) },
    disclosure: { strongestHeldOut: e.disclosure.strongestHeldOut, deltaJ: r(e.disclosure.deltaJ), relativePct: r(e.disclosure.relative * 100, 2), ci: [r(e.disclosure.ci[0]), r(e.disclosure.ci[1])], fixedArmsBeatingTransfer: e.disclosure.fixedArmsBeatingTransfer },
    control: { jCold: r(e.transferValue.jCold), jTransfer: r(e.transferValue.jTransfer), deltaJ: r(e.transferValue.deltaJ), relativePct: r(e.transferValue.relative * 100, 2), ci: [r(e.transferValue.ci[0]), r(e.transferValue.ci[1])], ciEntirelyPositive: e.transferValue.ciEntirelyPositive, coldLearning: r(e.development.coldLearning, 4) },
    sensitivity: { acquisitionCost: r(e.sensitivity.air1aAcquisitionCost, 4), jTransferWithAcquisition: r(e.sensitivity.jTransferWithAcquisition), deltaJVsBaseline: r(e.sensitivity.deltaJVsBaseline) },
    envA: { instances: e.envA.instances, arms: Object.values(e.envA.arms).map(arm), strongestFixed: e.envA.strongestFixed, deltaJVsStrongest: r(e.envA.deltaJVsStrongest), ciVsStrongest: [r(e.envA.ciVsStrongest[0]), r(e.envA.ciVsStrongest[1])] },
    development: Object.fromEntries([...FIXED_STRATEGIES_AIR2, "cold"].map((a) => [a, r(e.development.arms[a]?.J ?? null)])),
    decisions: e.decisions,
    perJob: Object.entries(e.perJob).map(([job, x]) => ({ job, unseen: e.unseenJobs.includes(job), transfer: `${x.transferAction} → ${x.transferStrategy} (${x.transferWorkers} workers)`, cold: `${x.coldAction} → ${x.coldStrategy}`, air1aInA: x.air1aStrategy, bestFixedB: x.bestFixedB, bestFixedA: x.bestFixedA })),
    probes: { total: e.probes.total, pass: e.probes.pass, byGate: Object.fromEntries(["G2", "G3", "R"].map((g) => [g, { total: p2.p2b.probes.filter((p) => p.gate === g).length, pass: p2.p2b.probes.filter((p) => p.gate === g && p.pass).length }])) },
    noise: { B: { mean: r(e.noise.B.mean, 3), max: r(e.noise.B.max, 3), pass: e.noise.B.pass, rounds: e.noise.B.rounds }, A: { mean: r(e.noise.A.mean, 3), max: r(e.noise.A.max, 3), pass: e.noise.A.pass, rounds: e.noise.A.rounds } },
    reliability: e.reliability,
    machine: { cpu: p1.inventory?.cpu_model ?? "unknown", cores: p1.inventory?.logical_cores ?? 0 },
    notes: POST_RUN_NOTES_AIR2,
    scope: SCOPE_AIR2,
  };
}

export function air2ViewFile(p2Text: string, p1Text: string, preregText: string): string {
  return `/**\n * Generated by npm run improvement-runtime:air2:view from fixtures/capability/air-2.json, air-2-p1.json and air-2-prereg.json.\n * Do not edit by hand; npm run check:improvement-runtime-air2 regenerates and compares it.\n * AIR-2 — cross-environment transfer. Real execution on the bot's machine in two CPU configurations (CPU only; no GPU, FPGA or ASIC); price is a declared proxy, not a market price.\n */\nexport const AIR2_VIEW = ${JSON.stringify(viewAIR2(p2Text, p1Text, preregText), null, 2)} as const;\n`;
}
