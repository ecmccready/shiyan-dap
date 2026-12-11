/**
 * TRC-1 + ACVR-2 Amendment C — Workbench execution plane. Amendment B's arm set (armSpecsB, imported read-only) and
 * Amendment B's engine, with one declared change (C1): no forced garbage collection before an arm. Arms run in the
 * seeded random order with process.hrtime.bigint timing and foreign-load accounting, as in #113's executor.
 */
import { join } from "node:path";
import { rmSync } from "node:fs";
import { generateTokensTRC1, prngTRC1, runCellsTRC1, runCompressedTRC1, runFlatTRC1, runRecursiveTRC1, type EnvTRC1, type RoundTRC1, type RunRecordTRC1, type WorkloadSpecTRC1 } from "@/engine/trc1";
import { machineBusySecondsAR5, processCpuSecondsAR5 } from "@/lib/capability/engine/agent-runtime/dispatch-ar5";
import { shuffledACVR2 } from "@/workbench/execution/executor";
import { runACVR2B } from "@/lib/capability/engine/trc1b/engine-b";
import { StoreB } from "@/lib/capability/engine/trc1b/store-b";
import type { ArmSpecB } from "@/workbench/execution-b/executor-b";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";
export { armSpecsB as armSpecsC, tokensOfB as tokensOfC, oracleOfB as oracleOfC } from "@/workbench/execution-b/executor-b";

/** C1: identical to Amendment B's measureWorkloadB except that no collection is forced before an arm. */
export function measureWorkloadC(s: WorkloadSpecTRC1, oracle: string, specs: ArmSpecB[], orderSeed: number, price: number, group: string): { runs: RunRecordTRC1[]; round: RoundTRC1 } {
  const order = shuffledACVR2(specs, orderSeed);
  const busy0 = machineBusySecondsAR5();
  const cpu0 = processCpuSecondsAR5();
  const t0 = process.hrtime.bigint();
  const runs: RunRecordTRC1[] = order.map((a, i) => {
    const r = a.exec();
    return { workload: s.id, stream: s.stream, position: s.position, unseen: s.unseen, L: s.gen.L, arm: a.arm, order: i, priced: (r.ledger.ns.total * price) / 1e9, ledger: r.ledger, correct: r.ledger.valueSha256 === oracle, oracleSha256: oracle };
  });
  const wallSeconds = Number(process.hrtime.bigint() - t0) / 1e9;
  const machineBusySeconds = machineBusySecondsAR5() - busy0;
  const processCpuSeconds = processCpuSecondsAR5() - cpu0;
  return { runs, round: { workload: s.id, group, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds } };
}

/** Discarded JIT warm-up on the warm-up seeds (same code paths as the measured arms; no forced collection). */
export function warmupC(warmupSeed: number, env: EnvTRC1, dir: string, frozen: CostModelACVR2) {
  const gens = [{ family: "subst" as const, L: 6, k: 6 }, { family: "iid" as const, L: 6, k: 12 }, { family: "mutsubst" as const, L: 6, k: 6, mu: 0.02 }];
  const store = new StoreB(env);
  const t0 = Date.now();
  const path = join(dir, `warmup-${process.pid}.jsonl`);
  gens.forEach((g, i) => {
    const tokens = generateTokensTRC1({ ...g, seed: warmupSeed + i });
    runFlatTRC1(tokens); runCellsTRC1(tokens); runRecursiveTRC1(tokens); runCompressedTRC1(tokens, { kind: "tau", tau: 0.5 });
    for (let d = 0; d <= g.L; d += 1) runACVR2B(tokens, { kind: "fixed", depth: d }, { store: store.view(), env, rng: prngTRC1(warmupSeed + 200 + d), journalPath: path, label: `warmup-${i}-${d}`, policyId: "warmup", frozen, refined: frozen });
    runACVR2B(tokens, 0.5, { store, env, rng: prngTRC1(warmupSeed + 100 + i), journalPath: path, label: `warmup-${i}`, policyId: "warmup", frozen, refined: frozen });
  });
  rmSync(path, { force: true });
  return { workloads: gens.length, ms: Date.now() - t0, note: "discarded; JIT warm-up on the warm-up seeds" };
}
