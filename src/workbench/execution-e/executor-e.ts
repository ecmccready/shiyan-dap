/**
 * TRC-1 + ACVR-2 Amendment E — Workbench execution plane. #116's arm set and engine (imported read-only) and D1 (the
 * untimed minor collection before every arm), with two declared changes: E1, an untimed CONDITIONAL full collection
 * before an arm, decided from the used heap alone (never from the arm), and E2, every fixed-depth sweep arm E@d measured
 * twice in independent positions of the same seeded random order, the record carrying the lower priced run.
 */
import { join } from "node:path";
import { rmSync } from "node:fs";
import { getHeapStatistics, setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { generateTokensTRC1, prngTRC1, runCellsTRC1, runCompressedTRC1, runFlatTRC1, runRecursiveTRC1, type EnvTRC1, type RoundTRC1, type RunRecordTRC1, type RunTRC1, type WorkloadSpecTRC1, type WorkloadTRC1 } from "@/engine/trc1";
import { machineBusySecondsAR5, processCpuSecondsAR5 } from "@/lib/capability/engine/agent-runtime/dispatch-ar5";
import { shuffledACVR2 } from "@/workbench/execution/executor";
import { runACVR2B } from "@/lib/capability/engine/trc1b/engine-b";
import { StoreB } from "@/lib/capability/engine/trc1b/store-b";
import type { ArmSpecB, SweepBaseB } from "@/workbench/execution-b/executor-b";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";
import { armSpecsD, minorCollectD } from "@/workbench/execution-d/executor-d";
export { tokensOfD as tokensOfE, oracleOfD as oracleOfE } from "@/workbench/execution-d/executor-d";

export const FULL_COLLECTION_HEAP_FACTOR_E = 1.5;
export const FULL_COLLECTION_HEAP_SLACK_E = 64e6;
export const SWEEP_REPEATS_E = 2;
const REPEAT_TAG = "#2";

let fullFn: (() => void) | null = null;
let heapAfterFull = 0;
let fullCollections = 0;
let minorCollections = 0;
/** E1: an untimed full collection, only when the used heap exceeds 1.5x the heap after the previous one plus 64 MB; then D1's minor collection. */
export function collectE(): void {
  if (!fullFn) { setFlagsFromString("--expose-gc"); fullFn = runInNewContext("gc") as () => void; }
  if (typeof fullFn !== "function") throw new Error("E1 requires the V8 gc function");
  if (getHeapStatistics().used_heap_size > heapAfterFull * FULL_COLLECTION_HEAP_FACTOR_E + FULL_COLLECTION_HEAP_SLACK_E) { fullFn(); fullCollections += 1; heapAfterFull = getHeapStatistics().used_heap_size; }
  minorCollectD(); minorCollections += 1;
}
export function collectionCountsE(): { full: number; minor: number } { return { full: fullCollections, minor: minorCollections }; }

/** #116's arm specs plus E2's second copy of every sweep arm (its own snapshot view), tagged `E@d#2`. */
export function armSpecsE(w: WorkloadTRC1, arms: readonly string[], tau: number | null, primary: (() => RunTRC1) | null, sweep: SweepBaseB | null): ArmSpecB[] {
  const first = armSpecsD(w, arms, tau, primary, sweep);
  const sweepArms = arms.filter((a) => a.startsWith("E@"));
  const second = sweepArms.length ? armSpecsD(w, sweepArms, tau, primary, sweep).map((s) => ({ arm: `${s.arm}${REPEAT_TAG}`, exec: s.exec })) : [];
  return [...first, ...second];
}

export type SweepRepeatE = { pricedRuns: [number, number]; nsRuns: [number, number]; orders: [number, number]; correctRuns: [boolean, boolean]; kept: 0 | 1 };
/** E1 + E2: #116's measureWorkloadD with E1's conditional full collection and E2's merged sweep records. */
export function measureWorkloadE(s: WorkloadSpecTRC1, oracle: string, specs: ArmSpecB[], orderSeed: number, price: number, group: string): { runs: (RunRecordTRC1 & { sweepRepeat?: SweepRepeatE })[]; round: RoundTRC1 } {
  const order = shuffledACVR2(specs, orderSeed);
  const busy0 = machineBusySecondsAR5();
  const cpu0 = processCpuSecondsAR5();
  const t0 = process.hrtime.bigint();
  const raw: RunRecordTRC1[] = order.map((a, i) => {
    collectE();
    const r = a.exec();
    return { workload: s.id, stream: s.stream, position: s.position, unseen: s.unseen, L: s.gen.L, arm: a.arm, order: i, priced: (r.ledger.ns.total * price) / 1e9, ledger: r.ledger, correct: r.ledger.valueSha256 === oracle, oracleSha256: oracle };
  });
  const wallSeconds = Number(process.hrtime.bigint() - t0) / 1e9;
  const machineBusySeconds = machineBusySecondsAR5() - busy0;
  const processCpuSeconds = processCpuSecondsAR5() - cpu0;
  const seconds = new Map(raw.filter((r) => r.arm.endsWith(REPEAT_TAG)).map((r) => [r.arm.slice(0, -REPEAT_TAG.length), r]));
  const runs = raw.filter((r) => !r.arm.endsWith(REPEAT_TAG)).map((r) => {
    const b = seconds.get(r.arm);
    if (!b) return r;
    const kept: 0 | 1 = b.priced < r.priced ? 1 : 0;
    const k = kept ? b : r;
    return { ...k, arm: r.arm, correct: r.correct && b.correct, sweepRepeat: { pricedRuns: [r.priced, b.priced] as [number, number], nsRuns: [r.ledger.ns.total, b.ledger.ns.total] as [number, number], orders: [r.order, b.order] as [number, number], correctRuns: [r.correct, b.correct] as [boolean, boolean], kept } };
  });
  if (seconds.size !== runs.filter((r) => "sweepRepeat" in r).length) throw new Error("E2: a sweep repeat has no first run");
  return { runs, round: { workload: s.id, group, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds } };
}

/** Discarded JIT warm-up on the warm-up seeds (same code paths as the measured arms, E1 and D1 included). */
export function warmupE(warmupSeed: number, env: EnvTRC1, dir: string, frozen: CostModelACVR2) {
  const gens = [{ family: "subst" as const, L: 6, k: 6 }, { family: "iid" as const, L: 6, k: 12 }, { family: "mutsubst" as const, L: 6, k: 6, mu: 0.02 }];
  const store = new StoreB(env);
  const t0 = Date.now();
  const path = join(dir, `warmup-${process.pid}.jsonl`);
  gens.forEach((g, i) => {
    const tokens = generateTokensTRC1({ ...g, seed: warmupSeed + i });
    collectE(); runFlatTRC1(tokens); collectE(); runCellsTRC1(tokens); collectE(); runRecursiveTRC1(tokens); collectE(); runCompressedTRC1(tokens, { kind: "tau", tau: 0.5 });
    for (let d = 0; d <= g.L; d += 1) for (let rep = 0; rep < SWEEP_REPEATS_E; rep += 1) { collectE(); runACVR2B(tokens, { kind: "fixed", depth: d }, { store: store.view(), env, rng: prngTRC1(warmupSeed + 200 + d), journalPath: path, label: `warmup-${i}-${d}`, policyId: "warmup", frozen, refined: frozen }); }
    collectE();
    runACVR2B(tokens, 0.5, { store, env, rng: prngTRC1(warmupSeed + 100 + i), journalPath: path, label: `warmup-${i}`, policyId: "warmup", frozen, refined: frozen });
  });
  rmSync(path, { force: true });
  return { workloads: gens.length, ms: Date.now() - t0, note: "discarded; JIT warm-up on the warm-up seeds" };
}
