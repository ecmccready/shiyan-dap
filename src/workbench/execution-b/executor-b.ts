/**
 * TRC-1 + ACVR-2 Amendment B — Workbench execution plane. Same arm set, seeded random arm order, one execution per arm,
 * process.hrtime.bigint timing and foreign-load accounting as Amendment A's executor.ts (imported read-only for the
 * workload / oracle helpers). Two differences, declared before the seal:
 *  - the primary closure and the fixed-depth sweep E″b@d run Amendment B's engine (runACVR2B) on a StoreB / ViewB;
 *  - M3 (lower-variance measurement, applied to EVERY arm alike): before each arm the Workbench runs one full garbage
 *    collection, untimed, so no arm pays for garbage another arm left behind; an arm's own allocations are still timed.
 */
import { join } from "node:path";
import { rmSync } from "node:fs";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { generateTokensTRC1, prngTRC1, runCellsTRC1, runCompressedTRC1, runFlatTRC1, runRecursiveTRC1, type EnvTRC1, type RoundTRC1, type RunRecordTRC1, type RunTRC1, type WorkloadSpecTRC1, type WorkloadTRC1 } from "@/engine/trc1";
import { machineBusySecondsAR5, processCpuSecondsAR5 } from "@/lib/capability/engine/agent-runtime/dispatch-ar5";
import { shuffledACVR2 } from "@/workbench/execution/executor";
export { tokensOfACVR2 as tokensOfB, oracleOfACVR2 as oracleOfB } from "@/workbench/execution/executor";
import { runACVR2B } from "@/lib/capability/engine/trc1b/engine-b";
import { StoreB } from "@/lib/capability/engine/trc1b/store-b";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";

setFlagsFromString("--expose-gc");
const fullGc = runInNewContext("gc") as () => void;
/** M3: one untimed full collection (exposed for the TDD). */
export const collectGarbageB = () => fullGc();

export type ArmSpecB = { arm: string; exec: () => RunTRC1 };
export type SweepBaseB = { store: StoreB; env: EnvTRC1; verifySeed: number; scratch: string; label: string; policyId: string; frozen: CostModelACVR2 };

/** A, B, C TRC-1's; D TRC-1's compressed arm with the policy's tau; E the primary closure (E″b); E@d Amendment B's engine at a fixed depth on a snapshot view. */
export function armSpecsB(w: WorkloadTRC1, arms: readonly string[], tau: number | null, primary: (() => RunTRC1) | null, sweep: SweepBaseB | null): ArmSpecB[] {
  return arms.map((arm) => {
    if (arm === "A") return { arm, exec: () => runFlatTRC1(w.tokens) };
    if (arm === "B") return { arm, exec: () => runCellsTRC1(w.tokens) };
    if (arm === "C") return { arm, exec: () => runRecursiveTRC1(w.tokens) };
    if (arm === "D") return { arm, exec: () => runCompressedTRC1(w.tokens, { kind: "tau", tau: tau! }) };
    if (arm === "E") return { arm, exec: () => primary!() };
    const d = Number(arm.slice(2));
    const sb = sweep!;
    const view = sb.store.view();
    return { arm, exec: () => runACVR2B(w.tokens, { kind: "fixed", depth: d }, { store: view, env: sb.env, rng: prngTRC1(sb.verifySeed), journalPath: sb.scratch, label: `${sb.label}|${arm}`, policyId: sb.policyId, frozen: sb.frozen, refined: sb.frozen }) };
  });
}

export function measureWorkloadB(s: WorkloadSpecTRC1, oracle: string, specs: ArmSpecB[], orderSeed: number, price: number, group: string): { runs: RunRecordTRC1[]; round: RoundTRC1 } {
  const order = shuffledACVR2(specs, orderSeed);
  const busy0 = machineBusySecondsAR5();
  const cpu0 = processCpuSecondsAR5();
  const t0 = process.hrtime.bigint();
  const runs: RunRecordTRC1[] = order.map((a, i) => {
    fullGc();
    const r = a.exec();
    return { workload: s.id, stream: s.stream, position: s.position, unseen: s.unseen, L: s.gen.L, arm: a.arm, order: i, priced: (r.ledger.ns.total * price) / 1e9, ledger: r.ledger, correct: r.ledger.valueSha256 === oracle, oracleSha256: oracle };
  });
  const wallSeconds = Number(process.hrtime.bigint() - t0) / 1e9;
  const machineBusySeconds = machineBusySecondsAR5() - busy0;
  const processCpuSeconds = processCpuSecondsAR5() - cpu0;
  return { runs, round: { workload: s.id, group, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds } };
}

/** Discarded JIT warm-up on the warm-up seeds (same code paths as the measured arms). */
export function warmupB(warmupSeed: number, env: EnvTRC1, dir: string, frozen: CostModelACVR2) {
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
  fullGc();
  return { workloads: gens.length, ms: Date.now() - t0, note: "discarded; JIT warm-up on the warm-up seeds" };
}
