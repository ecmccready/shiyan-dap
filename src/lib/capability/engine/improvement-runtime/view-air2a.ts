/**
 * AIR-2A page view: a pure function of the committed AIR-2A fixtures (P2 evaluation, P1, preregistration), AIR-2's
 * committed evaluation (the original NOT MET, shown next to the amendment) and the commit pins / post-run notes. The
 * generated data file is compared against this function by the AIR-2A check.
 */
import { AIR2A_NAME, FIXED_STRATEGIES_AIR2A, QUESTION_AIR2A, SCOPE_AIR2A } from "./protocol-air2a";
import type { EvaluationAIR2A } from "./evaluate-air2a";
import { AIR2A_P1_COMMIT, AIR2A_P2_COMMIT, AIR2A_SEAL_COMMIT, POST_RUN_NOTES_AIR2A } from "./commits-air2a";

export const AIR2A_VIEW_PATH = "src/components/capability/improvement-runtime-air2a-data.ts";

type Arm = EvaluationAIR2A["envB"]["arms"][string];
const r = (x: number | null | undefined, d = 6) => (x === null || x === undefined || !Number.isFinite(x) ? null : Number(x.toFixed(d)));
const arm = (a: Arm) => ({ arm: a.arm, J: r(a.J, 6), total: r(a.total, 4), execution: r(a.execution, 4), planning: r(a.planning, 4), verification: r(a.verification, 4), memory: r(a.memory, 4), learning: r(a.learning, 4), transfer: r(a.transfer, 6), nVerified: a.nVerified, nOutcomes: a.nOutcomes, throughput: r(a.throughput, 3), coreSecondsPerVerified: r(a.coreSecondsPerVerified, 4) });

type EnvFp = { sha256: string; fields: Record<string, unknown> };
export function viewAIR2A(p2Text: string, p1Text: string, preregText: string, originalText: string) {
  const p2 = JSON.parse(p2Text) as { evaluation: EvaluationAIR2A; p2b: { envFingerprint: EnvFp; probes: { id: string; gate: string; pass: boolean }[] }; p2a: { envFingerprint: EnvFp } };
  const p1 = JSON.parse(p1Text) as { inventory?: { cpu_model?: string; logical_cores?: number }; freeze: { transferRows: { job: string; action: string; strategy: string; sourceStrategy: string | null; workers: number | null; calibrated: boolean }[] } };
  const orig = (JSON.parse(originalText) as { preregistrationHash: string; evaluation: EvaluationAIR2A }).evaluation;
  const origHash = (JSON.parse(originalText) as { preregistrationHash: string }).preregistrationHash;
  const pre = JSON.parse(preregText) as { preregistrationHash: string; shortfall_analysis: { causes: string[]; headline: { shortfallTotal: number; shortfallPctPoints: number }; components: { adaptiveOverhead: number }; devEvidence: { labelMatches: number; calibratedMatches: number; total: number } }; environments: Record<"A" | "B", { backend: string; description: string; cpus: number; affinity: string; workers: Record<string, number> }>; held_out: { first_seed: number; last_seed: number; seed_count: number; unseen: string[] }; development: { first_seed: number; last_seed: number; seed_count: number } };
  const e = p2.evaluation;
  const fp = (x: EnvFp) => ({ sha256: x.sha256, cpusAllowedList: String(x.fields.cpusAllowedList ?? ""), availableParallelism: Number(x.fields.availableParallelism ?? 0), backend: String(x.fields.backend ?? ""), machineSha256: String(x.fields.machineSha256 ?? "") });
  return {
    name: AIR2A_NAME,
    question: QUESTION_AIR2A,
    verdict: e.verdict,
    reason: e.reason,
    gates: e.gates,
    preregistrationHash: pre.preregistrationHash,
    original: { milestone: "AIR-2", preregistrationHash: origHash, verdict: orig.verdict, reason: orig.reason, gates: orig.gates, baseline: orig.baseline, jTransfer: r(orig.envB.jTransfer), jBaseline: r(orig.envB.jBaseline), deltaJ: r(orig.envB.deltaJ), relativePct: r(orig.envB.relative * 100, 2), ci: [r(orig.envB.ci[0]), r(orig.envB.ci[1])], ciEntirelyPositive: orig.envB.ciEntirelyPositive, marginPct: r(orig.envB.margin * 100, 0), shortfallPctPoints: r((orig.envB.margin - orig.envB.relative) * 100, 2) },
    shortfall: { causes: pre.shortfall_analysis.causes, shortfallTotal: pre.shortfall_analysis.headline.shortfallTotal, adaptiveOverhead: pre.shortfall_analysis.components.adaptiveOverhead, devEvidence: pre.shortfall_analysis.devEvidence, kProvenance: (pre as unknown as { rules: { kProvenance: string } }).rules.kProvenance },
    calibration: { changed: p1.freeze.transferRows.filter((x) => x.calibrated).map((x) => ({ job: x.job, label: x.sourceStrategy, calibrated: x.strategy, workers: x.workers })), transferRows: p1.freeze.transferRows.filter((x) => x.action === "TRANSFER").length, refuseRows: p1.freeze.transferRows.filter((x) => x.action === "REFUSE").length },
    commits: { seal: AIR2A_SEAL_COMMIT, p1: AIR2A_P1_COMMIT, p2: AIR2A_P2_COMMIT },
    environments: (["A", "B"] as const).map((k) => ({ env: k, backend: pre.environments[k].backend, description: pre.environments[k].description, cpus: pre.environments[k].cpus, affinity: pre.environments[k].affinity, workers: pre.environments[k].workers, fingerprint: fp(k === "A" ? p2.p2a.envFingerprint : p2.p2b.envFingerprint) })),
    seeds: { development: pre.development, heldOut: { first_seed: pre.held_out.first_seed, last_seed: pre.held_out.last_seed, seed_count: pre.held_out.seed_count } },
    baseline: e.baseline,
    envB: { instances: e.envB.instances, arms: Object.values(e.envB.arms).map(arm), jTransfer: r(e.envB.jTransfer), jBaseline: r(e.envB.jBaseline), deltaJ: r(e.envB.deltaJ), relativePct: r(e.envB.relative * 100, 2), ci: [r(e.envB.ci[0]), r(e.envB.ci[1])], ciEntirelyPositive: e.envB.ciEntirelyPositive, marginOk: e.envB.marginOk, marginPct: r(e.envB.margin * 100, 0), transferCost: r(e.envB.transferCost, 6), sharedMemory: r(e.envB.sharedMemory, 6) },
    disclosure: { strongestHeldOut: e.disclosure.strongestHeldOut, deltaJ: r(e.disclosure.deltaJ), relativePct: r(e.disclosure.relative * 100, 2), ci: [r(e.disclosure.ci[0]), r(e.disclosure.ci[1])], fixedArmsBeatingTransfer: e.disclosure.fixedArmsBeatingTransfer },
    control: { jCold: r(e.transferValue.jCold), jTransfer: r(e.transferValue.jTransfer), deltaJ: r(e.transferValue.deltaJ), relativePct: r(e.transferValue.relative * 100, 2), ci: [r(e.transferValue.ci[0]), r(e.transferValue.ci[1])], ciEntirelyPositive: e.transferValue.ciEntirelyPositive, coldLearning: r(e.development.coldLearning, 4) },
    sensitivity: { acquisitionCost: r(e.sensitivity.air1aAcquisitionCost, 4), jTransferWithAcquisition: r(e.sensitivity.jTransferWithAcquisition), deltaJVsBaseline: r(e.sensitivity.deltaJVsBaseline) },
    envA: { instances: e.envA.instances, arms: Object.values(e.envA.arms).map(arm), strongestFixed: e.envA.strongestFixed, deltaJVsStrongest: r(e.envA.deltaJVsStrongest), ciVsStrongest: [r(e.envA.ciVsStrongest[0]), r(e.envA.ciVsStrongest[1])] },
    development: Object.fromEntries([...FIXED_STRATEGIES_AIR2A, "cold"].map((a) => [a, r(e.development.arms[a]?.J ?? null)])),
    decisions: e.decisions,
    perJob: Object.entries(e.perJob).map(([job, x]) => ({ job, label: p1.freeze.transferRows.find((t) => t.job === job)?.sourceStrategy ?? null, unseen: e.unseenJobs.includes(job), transfer: `${x.transferAction} → ${x.transferStrategy} (${x.transferWorkers} workers)`, cold: `${x.coldAction} → ${x.coldStrategy}`, air1aInA: x.air1aStrategy, bestFixedB: x.bestFixedB, bestFixedA: x.bestFixedA })),
    probes: { total: e.probes.total, pass: e.probes.pass, byGate: Object.fromEntries(["G2", "G3", "R"].map((g) => [g, { total: p2.p2b.probes.filter((p) => p.gate === g).length, pass: p2.p2b.probes.filter((p) => p.gate === g && p.pass).length }])) },
    noise: { B: { mean: r(e.noise.B.mean, 3), max: r(e.noise.B.max, 3), pass: e.noise.B.pass, rounds: e.noise.B.rounds }, A: { mean: r(e.noise.A.mean, 3), max: r(e.noise.A.max, 3), pass: e.noise.A.pass, rounds: e.noise.A.rounds } },
    reliability: e.reliability,
    machine: { cpu: p1.inventory?.cpu_model ?? "unknown", cores: p1.inventory?.logical_cores ?? 0 },
    notes: POST_RUN_NOTES_AIR2A,
    scope: SCOPE_AIR2A,
  };
}

export function air2aViewFile(p2Text: string, p1Text: string, preregText: string, originalText: string): string {
  return `/**\n * Generated by npm run improvement-runtime:air2a:view from fixtures/capability/air-2a.json, air-2a-p1.json, air-2a-prereg.json and AIR-2's air-2.json.\n * Do not edit by hand; npm run check:improvement-runtime-air2a regenerates and compares it.\n * AIR-2A — Amendment A to AIR-2 (cross-environment transfer). Real execution on the bot's machine in two CPU configurations (CPU only; no GPU, FPGA or ASIC); price is a declared proxy, not a market price.\n */\nexport const AIR2A_VIEW = ${JSON.stringify(viewAIR2A(p2Text, p1Text, preregText, originalText), null, 2)} as const;\n`;
}
