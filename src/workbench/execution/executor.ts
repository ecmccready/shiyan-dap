/**
 * TRC-1 + ACVR-2 — W5 Workbench execution plane. Executes the arms the Workspace assigns on one workload, in a seeded
 * random order, once each, measuring every arm with process.hrtime.bigint and the machine's foreign load over the round;
 * returns evidence records. It makes no policy decision: the stopping policy and cost model arrive from the Workspace.
 */
import { join } from "node:path";
import { rmSync } from "node:fs";
import { generateTokensTRC1, prngTRC1, runCellsTRC1, runCompressedTRC1, runFlatTRC1, runRecursiveTRC1, WORKLOAD_CONTRACT_TRC1, bigToMatTRC1, matHashTRC1, oracleProductTRC1, type EnvTRC1, type RoundTRC1, type RunRecordTRC1, type RunTRC1, type WorkloadSpecTRC1, type WorkloadTRC1 } from "@/engine/trc1";
import { machineBusySecondsAR5, processCpuSecondsAR5 } from "@/lib/capability/engine/agent-runtime/dispatch-ar5";
import { SelfStoreTRC1A } from "@/lib/capability/engine/trc1a/self-trc1a";
import { runACVR2 } from "@/engine/acvr2/engine-acvr2";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";

export const tokensOfACVR2 = (s: WorkloadSpecTRC1): WorkloadTRC1 => ({ id: s.id, family: s.gen.family, L: s.gen.L, tokens: generateTokensTRC1(s.gen), contract: WORKLOAD_CONTRACT_TRC1 });
export const oracleOfACVR2 = (w: WorkloadTRC1) => matHashTRC1(bigToMatTRC1(oracleProductTRC1(w.tokens)));

export function shuffledACVR2<T>(xs: readonly T[], seed: number): T[] {
  const r = prngTRC1(seed);
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i -= 1) { const j = r() % (i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}

export type ArmSpecACVR2 = { arm: string; exec: () => RunTRC1 };
export type SweepBaseACVR2 = { store: SelfStoreTRC1A; env: EnvTRC1; verifySeed: number; scratch: string; label: string; policyId: string; frozen: CostModelACVR2 };

/** Arm executors: A, B, C TRC-1's; D TRC-1's compressed arm with the policy's tau; E the primary closure; E@d the engine at fixed depth on a snapshot view. */
export function armSpecsACVR2(w: WorkloadTRC1, arms: readonly string[], tau: number | null, primary: (() => RunTRC1) | null, sweep: SweepBaseACVR2 | null): ArmSpecACVR2[] {
  return arms.map((arm) => {
    if (arm === "A") return { arm, exec: () => runFlatTRC1(w.tokens) };
    if (arm === "B") return { arm, exec: () => runCellsTRC1(w.tokens) };
    if (arm === "C") return { arm, exec: () => runRecursiveTRC1(w.tokens) };
    if (arm === "D") return { arm, exec: () => runCompressedTRC1(w.tokens, { kind: "tau", tau: tau! }) };
    if (arm === "E") return { arm, exec: () => primary!() };
    const d = Number(arm.slice(2));
    const sb = sweep!;
    const view = sb.store.view();
    return { arm, exec: () => runACVR2(w.tokens, { kind: "fixed", depth: d }, { store: view, env: sb.env, rng: prngTRC1(sb.verifySeed), journalPath: sb.scratch, label: `${sb.label}|${arm}`, policyId: sb.policyId, frozen: sb.frozen, refined: sb.frozen }) };
  });
}
export const sweepArmsACVR2 = (L: number) => Array.from({ length: L + 1 }, (_, d) => `E@${d}`);

export function measureWorkloadACVR2(s: WorkloadSpecTRC1, oracle: string, specs: ArmSpecACVR2[], orderSeed: number, price: number, group: string): { runs: RunRecordTRC1[]; round: RoundTRC1 } {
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

/** Discarded JIT warm-up on the warm-up seeds (same code paths as the measured arms). */
export function warmupACVR2(warmupSeed: number, env: EnvTRC1, dir: string, frozen: CostModelACVR2) {
  const gens = [{ family: "subst" as const, L: 6, k: 6 }, { family: "iid" as const, L: 6, k: 12 }, { family: "mutsubst" as const, L: 6, k: 6, mu: 0.02 }];
  const store = new SelfStoreTRC1A(env);
  const t0 = Date.now();
  const path = join(dir, `warmup-${process.pid}.jsonl`);
  gens.forEach((g, i) => {
    const tokens = generateTokensTRC1({ ...g, seed: warmupSeed + i });
    runFlatTRC1(tokens); runCellsTRC1(tokens); runRecursiveTRC1(tokens); runCompressedTRC1(tokens, { kind: "tau", tau: 0.5 });
    for (let d = 0; d <= g.L; d += 1) runACVR2(tokens, { kind: "fixed", depth: d }, { store: store.view(), env, rng: prngTRC1(warmupSeed + 200 + d), journalPath: path, label: `warmup-${i}-${d}`, policyId: "warmup", frozen, refined: frozen });
    runACVR2(tokens, 0.5, { store, env, rng: prngTRC1(warmupSeed + 100 + i), journalPath: path, label: `warmup-${i}`, policyId: "warmup", frozen, refined: frozen });
  });
  rmSync(path, { force: true });
  return { workloads: gens.length, ms: Date.now() - t0, note: "discarded; JIT warm-up on the warm-up seeds" };
}
