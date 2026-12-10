/**
 * AIR-2A cross-environment transfer with capacity calibration (the amendment's mechanism change, M1).
 *
 * AIR-2's import and portable conditions C1-C5 are imported UNCHANGED (transfer-air2.ts is pinned byte-identical): a
 * workload is admitted for transfer exactly when AIR-2 would have admitted it. AIR-2 then ran the source strategy's
 * LABEL in Environment B (w4 = N/2 workers = 4 on Environment A but 2 on Environment B). AIR-2's sealed held-out run
 * showed that this label mapping lost money on every cell whose retained strategy was parallel (shortfall analysis in the
 * AIR-2A preregistration). AIR-2A adds one declared step, K (capacity calibration), applied only to admitted transfers:
 *
 *   For every candidate t that Environment B can express, find the Environment A candidate c of the same source cell
 *   with the SAME absolute worker count (Environment A: inline 0, w1 1, w4 4, w8 8; Environment B: inline 0, w1 1,
 *   w4 2, w8 4). c is eligible when it never failed verification, was not rejected and has n >= N_MIN measured costs in
 *   Environment A's committed knowledge. Its Environment A mean cost is re-priced with the TARGET backend's declared
 *   price schedule: est_B(t) = mean_A(c) * price_B(held_t) / price_A(held_c) (held is the same for the same worker
 *   count). The transferred strategy is the t with the lowest est_B (ties: inline, w1, w4, w8). If no candidate is
 *   eligible the workload is REFUSED (Environment B's default runs).
 *
 * K reads only the stored import (Environment A's committed, verified evidence) and the target backend's DECLARED
 * capability descriptor (CPU count, allocation map, price schedule). It never reads an Environment B measurement, and
 * no Environment A number ever enters an Environment B cost (Environment B still measures every trial itself). Pure
 * function (no clock, no randomness): P2-B, P3 and the check re-derive every decision bit-for-bit.
 */
import { sha256Text, stableJson } from "../hash";
import type { JobParamsAR5 } from "../agent-runtime/kernels-ar5";
import type { JobSpecAR5 } from "../agent-runtime/suite-ar5";
import { N_MIN_AIR1 } from "./modules-air1";
import { BACKEND_A_AIR2, workersFor, type BackendAIR2 } from "./backend-air2";
import { decideTransferAIR2, type EnvKeyAIR2, type RunningAdapterAIR2, type SourceImportAIR2, type TransferDecisionAIR2 } from "./transfer-air2";
import type { HeldDeciderAIR2 } from "./runtime-air2";

export {
  envKeyEqualAIR2 as envKeyEqualAIR2A, sourcePreregistrationAIR2 as sourcePreregistrationAIR2A, expectedSourceShaAIR2 as expectedSourceShaAIR2A,
  importFromTextAIR2 as importFromTextAIR2A, importSourceAIR2 as importSourceAIR2A, runningAdapterAIR2 as runningAdapterAIR2A,
} from "./transfer-air2";
export type { EnvKeyAIR2 as EnvKeyAIR2A, SourceImportAIR2 as SourceImportAIR2A, RunningAdapterAIR2 as RunningAdapterAIR2A, TransferActionAIR2 as TransferActionAIR2A } from "./transfer-air2";

export const CANDIDATES_AIR2A = ["inline", "w1", "w4", "w8"] as const;

export type CalibrationRowAIR2A = { readonly target: string; readonly workers: number; readonly held: number; readonly source: string | null; readonly sourceN: number; readonly sourceMean: number | null; readonly factor: number | null; readonly estimate: number | null; readonly eligible: boolean; readonly why: string };
export type CalibrationAIR2A = { readonly cellKey: string; readonly sourceStrategy: string; readonly chosen: string | null; readonly rows: readonly CalibrationRowAIR2A[]; readonly changed: boolean };
export type TransferDecisionAIR2A = TransferDecisionAIR2 & { readonly calibration: CalibrationAIR2A | null; readonly K: boolean | null };

const heldOf = (workers: number) => (workers === 0 ? 1 : 1 + workers);

/** The declared calibration step K for one admitted source cell (pure). */
export function calibrateAIR2A(imp: SourceImportAIR2, cellKey: string, sourceStrategy: string, target: BackendAIR2, source: BackendAIR2 = BACKEND_A_AIR2): CalibrationAIR2A {
  const cell = imp.cells.find((c) => c.key === cellKey);
  const rows: CalibrationRowAIR2A[] = [];
  for (const t of CANDIDATES_AIR2A) {
    const alloc = target.allocationOf(t);
    if (!alloc) { rows.push({ target: t, workers: -1, held: -1, source: null, sourceN: 0, sourceMean: null, factor: null, estimate: null, eligible: false, why: `target ${target.id} cannot express ${t}` }); continue; }
    const k = alloc.workers;
    const match = cell?.candidates.find((c) => workersFor(c.id, source.cpus) === k) ?? null;
    if (!match) { rows.push({ target: t, workers: k, held: alloc.held, source: null, sourceN: 0, sourceMean: null, factor: null, estimate: null, eligible: false, why: `no Environment A candidate with ${k} worker(s)` }); continue; }
    const n = match.costs.length;
    const eligible = match.failed === 0 && match.state !== "rejected" && n >= N_MIN_AIR1;
    const m = n ? match.costs.reduce((s, x) => s + x, 0) / n : null;
    const factor = target.price(heldOf(k)) / source.price(heldOf(k));
    rows.push({ target: t, workers: k, held: alloc.held, source: match.id, sourceN: n, sourceMean: m, factor, estimate: eligible && m !== null ? m * factor : null, eligible, why: eligible ? `Environment A ${match.id} (${k} worker(s), n ${n}, state ${match.state}) re-priced x${factor.toFixed(6)}` : `Environment A ${match.id} not eligible (failed ${match.failed}, state ${match.state}, n ${n} < ${N_MIN_AIR1} or rejected)` });
  }
  let chosen: string | null = null; let best = Number.POSITIVE_INFINITY;
  for (const r of rows) if (r.eligible && r.estimate !== null && r.estimate < best) { best = r.estimate; chosen = r.target; }
  return { cellKey, sourceStrategy, chosen, rows, changed: chosen !== null && chosen !== sourceStrategy };
}

/** The declared AIR-2A transfer rule: AIR-2's C1-C5 unchanged, then K on every admitted TRANSFER. */
export function decideTransferAIR2A(p: JobParamsAR5, imp: SourceImportAIR2 | null, running: RunningAdapterAIR2, target: { backend: BackendAIR2; env: EnvKeyAIR2 }, defaultStrategy: string, revoked: ReadonlySet<string>): TransferDecisionAIR2A {
  const d = decideTransferAIR2(p, imp, running, target, defaultStrategy, revoked);
  if (d.action !== "TRANSFER" || !imp || !d.cellKey || !d.sourceStrategy) return { ...d, calibration: null, K: null };
  const cal = calibrateAIR2A(imp, d.cellKey, d.sourceStrategy, target.backend);
  if (!cal.chosen) {
    return { ...d, action: "REFUSE", strategy: defaultStrategy, workers: target.backend.allocationOf(defaultStrategy)?.workers ?? null, calibration: cal, K: false, reason: `REFUSE: K calibration: no eligible Environment A evidence at a worker count ${target.backend.id} can express (cell ${d.cellKey}); Environment B's default ${defaultStrategy} runs` };
  }
  const alloc = target.backend.allocationOf(cal.chosen)!;
  const est = cal.rows.find((r) => r.target === cal.chosen)!;
  return {
    ...d, strategy: cal.chosen, workers: alloc.workers, calibration: cal, K: true,
    reason: `${d.reason}; K calibration: ${cal.changed ? `label ${d.sourceStrategy} replaced by` : "kept"} ${cal.chosen} (${alloc.workers} worker(s) on ${target.backend.id}; est ${est.estimate!.toFixed(6)} from Environment A ${est.source} re-priced x${est.factor!.toFixed(6)})`,
  };
}

export function transferTableAIR2A(specs: readonly JobSpecAR5[], imp: SourceImportAIR2 | null, running: RunningAdapterAIR2, target: { backend: BackendAIR2; env: EnvKeyAIR2 }, defaultStrategy: string) {
  const rows = specs.map((s) => { const d = decideTransferAIR2A(s.params, imp, running, target, defaultStrategy, new Set()); return { job: s.id, action: d.action, strategy: d.strategy, sourceStrategy: d.sourceStrategy, cellKey: d.cellKey, workers: d.workers, conditions: d.conditions, K: d.K, calibrated: d.calibration?.changed ?? false }; });
  return { rows, sha256: sha256Text(stableJson(rows)) };
}

export function transferDeciderAIR2A(imp: SourceImportAIR2 | null, running: RunningAdapterAIR2, target: { backend: BackendAIR2; env: EnvKeyAIR2 }, defaultStrategy: string, revoked: Set<string>): HeldDeciderAIR2 & { readonly decisions: Map<string, TransferDecisionAIR2A> } {
  const decisions = new Map<string, TransferDecisionAIR2A>();
  return { arm: "transfer", memo: new Map(), decisions, decide(job) { const d = decideTransferAIR2A(job.params, imp, running, target, defaultStrategy, revoked); decisions.set(job.id, d); return { action: d.action, strategy: d.strategy, reason: d.reason, cellKey: d.cellKey }; } };
}
