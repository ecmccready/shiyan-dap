/**
 * TRC-1 + ACVR-2 Amendment D — Workbench execution plane. #115's arm set and engine (imported read-only), with one
 * declared change (D1): an untimed young-generation (minor) garbage collection immediately before every arm, outside
 * the arm's timed region, for every arm alike. Arms run in the seeded random order with process.hrtime.bigint timing and
 * foreign-load accounting, as in #113's executor.
 */
import { join } from "node:path";
import { rmSync } from "node:fs";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { generateTokensTRC1, prngTRC1, runCellsTRC1, runCompressedTRC1, runFlatTRC1, runRecursiveTRC1, type EnvTRC1, type RoundTRC1, type RunRecordTRC1, type WorkloadSpecTRC1 } from "@/engine/trc1";
import { machineBusySecondsAR5, processCpuSecondsAR5 } from "@/lib/capability/engine/agent-runtime/dispatch-ar5";
import { shuffledACVR2 } from "@/workbench/execution/executor";
import { runACVR2B } from "@/lib/capability/engine/trc1b/engine-b";
import { StoreB } from "@/lib/capability/engine/trc1b/store-b";
import type { ArmSpecB } from "@/workbench/execution-b/executor-b";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";
export { armSpecsC as armSpecsD, tokensOfC as tokensOfD, oracleOfC as oracleOfD } from "@/workbench/execution-c/executor-c";

let gcFn: ((o?: { type: string }) => void) | null = null;
/** D1's collector: V8's gc() exposed at run time; refuses to run without it (no silent fallback). */
export function minorCollectD(): void {
  if (!gcFn) { setFlagsFromString("--expose-gc"); gcFn = runInNewContext("gc") as (o?: { type: string }) => void; }
  if (typeof gcFn !== "function") throw new Error("D1 requires the V8 gc function");
  gcFn({ type: "minor" });
}
let minorCollections = 0;
/** Number of D1 collections run by measureWorkloadD in this process. */
export function minorCollectionCountD(): number { return minorCollections; }

/** D1: identical to #115's measureWorkloadC except for the untimed minor collection before each arm. */
export function measureWorkloadD(s: WorkloadSpecTRC1, oracle: string, specs: ArmSpecB[], orderSeed: number, price: number, group: string): { runs: RunRecordTRC1[]; round: RoundTRC1 } {
  const order = shuffledACVR2(specs, orderSeed);
  const busy0 = machineBusySecondsAR5();
  const cpu0 = processCpuSecondsAR5();
  const t0 = process.hrtime.bigint();
  const runs: RunRecordTRC1[] = order.map((a, i) => {
    minorCollectD(); minorCollections += 1;
    const r = a.exec();
    return { workload: s.id, stream: s.stream, position: s.position, unseen: s.unseen, L: s.gen.L, arm: a.arm, order: i, priced: (r.ledger.ns.total * price) / 1e9, ledger: r.ledger, correct: r.ledger.valueSha256 === oracle, oracleSha256: oracle };
  });
  const wallSeconds = Number(process.hrtime.bigint() - t0) / 1e9;
  const machineBusySeconds = machineBusySecondsAR5() - busy0;
  const processCpuSeconds = processCpuSecondsAR5() - cpu0;
  return { runs, round: { workload: s.id, group, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds } };
}

/** Discarded JIT warm-up on the warm-up seeds (same code paths as the measured arms, the D1 collection included). */
export function warmupD(warmupSeed: number, env: EnvTRC1, dir: string, frozen: CostModelACVR2) {
  const gens = [{ family: "subst" as const, L: 6, k: 6 }, { family: "iid" as const, L: 6, k: 12 }, { family: "mutsubst" as const, L: 6, k: 6, mu: 0.02 }];
  const store = new StoreB(env);
  const t0 = Date.now();
  const path = join(dir, `warmup-${process.pid}.jsonl`);
  gens.forEach((g, i) => {
    const tokens = generateTokensTRC1({ ...g, seed: warmupSeed + i });
    minorCollectD(); runFlatTRC1(tokens); minorCollectD(); runCellsTRC1(tokens); minorCollectD(); runRecursiveTRC1(tokens); minorCollectD(); runCompressedTRC1(tokens, { kind: "tau", tau: 0.5 });
    for (let d = 0; d <= g.L; d += 1) { minorCollectD(); runACVR2B(tokens, { kind: "fixed", depth: d }, { store: store.view(), env, rng: prngTRC1(warmupSeed + 200 + d), journalPath: path, label: `warmup-${i}-${d}`, policyId: "warmup", frozen, refined: frozen }); }
    minorCollectD();
    runACVR2B(tokens, 0.5, { store, env, rng: prngTRC1(warmupSeed + 100 + i), journalPath: path, label: `warmup-${i}`, policyId: "warmup", frozen, refined: frozen });
  });
  rmSync(path, { force: true });
  return { workloads: gens.length, ms: Date.now() - t0, note: "discarded; JIT warm-up on the warm-up seeds" };
}
