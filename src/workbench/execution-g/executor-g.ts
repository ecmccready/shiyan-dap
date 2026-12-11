/**
 * TRC-1 + ACVR-2 Amendment G — Workbench execution plane. #117's measurement is imported read-only and used unchanged:
 * E1 (the untimed conditional full collection) and D1 (the untimed minor collection) before every arm (measureWorkloadE);
 * held-out reference sweep arms E@d measured twice with the lower price kept (#117's measurement, identical A9); F2's
 * single-measurement development pass and charged re-measurement (#118's rule, same code shape). What differs, declared
 * before the seal: every arm that runs the primary engine — the primary E closure built by the launcher, every sweep arm
 * E@d (development and held-out reference), the warm-up and every learning measurement — runs Amendment G's engine
 * (runACVR2G: #114's engine plus G1's memoized residual close). Arms A-D are TRC-1's, unchanged.
 */
import { join } from "node:path";
import { rmSync } from "node:fs";
import { generateTokensTRC1, prngTRC1, runCellsTRC1, runCompressedTRC1, runFlatTRC1, runRecursiveTRC1, type EnvTRC1, type RoundTRC1, type RunRecordTRC1, type RunTRC1, type WorkloadSpecTRC1, type WorkloadTRC1 } from "@/engine/trc1";
import type { ArmSpecB, SweepBaseB } from "@/workbench/execution-b/executor-b";
import { StoreB } from "@/lib/capability/engine/trc1b/store-b";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";
import { collectE, measureWorkloadE, SWEEP_REPEATS_E } from "@/workbench/execution-e/executor-e";
import { runACVR2G } from "@/lib/capability/engine/trc1g/engine-g";
export { measureWorkloadE as measureWorkloadG, collectionCountsE as collectionCountsG, oracleOfE as oracleOfG, tokensOfE as tokensOfG, collectE as collectG } from "@/workbench/execution-e/executor-e";

/** #117's repeat tag for the second copy of a held-out reference sweep arm (measureWorkloadE merges `E@d#2` into `E@d`). */
export const REPEAT_TAG_G = "#2";

/** A, B, C, D TRC-1's arms (unchanged); E the primary closure; E@d Amendment G's engine at a fixed depth on a snapshot view. */
export function singleArmSpecsG(w: WorkloadTRC1, arms: readonly string[], tau: number | null, primary: (() => RunTRC1) | null, sweep: SweepBaseB | null): ArmSpecB[] {
  return arms.map((arm) => {
    if (arm === "A") return { arm, exec: () => runFlatTRC1(w.tokens) };
    if (arm === "B") return { arm, exec: () => runCellsTRC1(w.tokens) };
    if (arm === "C") return { arm, exec: () => runRecursiveTRC1(w.tokens) };
    if (arm === "D") return { arm, exec: () => runCompressedTRC1(w.tokens, { kind: "tau", tau: tau! }) };
    if (arm === "E") return { arm, exec: () => primary!() };
    if (!/^E@\d+$/.test(arm)) throw new Error(`unknown arm ${arm}`);
    const d = Number(arm.slice(2));
    const sb = sweep!;
    const view = sb.store.view();
    return { arm, exec: () => runACVR2G(w.tokens, { kind: "fixed", depth: d }, { store: view, env: sb.env, rng: prngTRC1(sb.verifySeed), journalPath: sb.scratch, label: `${sb.label}|${arm}`, policyId: sb.policyId, frozen: sb.frozen, refined: sb.frozen }) };
  });
}

/** Held-out arm specs: the single specs plus #117's second copy of every reference sweep arm (its own snapshot view), tagged `E@d#2`. */
export function heldArmSpecsG(w: WorkloadTRC1, arms: readonly string[], tau: number | null, primary: (() => RunTRC1) | null, sweep: SweepBaseB | null): ArmSpecB[] {
  const first = singleArmSpecsG(w, arms, tau, primary, sweep);
  const sweepArms = arms.filter((a) => a.startsWith("E@"));
  const second = sweepArms.length ? singleArmSpecsG(w, sweepArms, tau, primary, sweep).map((s) => ({ arm: `${s.arm}${REPEAT_TAG_G}`, exec: s.exec })) : [];
  return [...first, ...second];
}

export type RemeasureG = { pricedRuns: [number, number]; nsRuns: [number, number]; correctRuns: [boolean, boolean]; kept: 0 | 1; reason: "spike" | "boundary" | "spike+boundary" };
/** F2 (unchanged rule): one further measurement of the given sweep points (E1 + D1 before each, a fresh seeded random order), merged into the first records: the lower price is kept, both timings recorded, correct only if both runs are. */
export function remeasureG(s: WorkloadSpecTRC1, oracle: string, w: WorkloadTRC1, first: readonly RunRecordTRC1[], points: ReadonlyMap<string, RemeasureG["reason"]>, sweep: SweepBaseB, orderSeed: number, price: number, group: string): { runs: (RunRecordTRC1 & { remeasure?: RemeasureG })[]; second: RunRecordTRC1[]; round: RoundTRC1 | null } {
  const arms = [...points.keys()];
  if (arms.length === 0) return { runs: [...first], second: [], round: null };
  const m = measureWorkloadE(s, oracle, singleArmSpecsG(w, arms, null, null, sweep), orderSeed, price, group);
  const byArm = new Map(m.runs.map((r) => [r.arm, r]));
  const runs = first.map((r) => {
    const b = byArm.get(r.arm);
    if (!b) return r;
    const kept: 0 | 1 = b.priced < r.priced ? 1 : 0;
    const k = kept ? b : r;
    return { ...k, arm: r.arm, order: r.order, correct: r.correct && b.correct, remeasure: { pricedRuns: [r.priced, b.priced] as [number, number], nsRuns: [r.ledger.ns.total, b.ledger.ns.total] as [number, number], correctRuns: [r.correct, b.correct] as [boolean, boolean], kept, reason: points.get(r.arm)! } };
  });
  if (arms.some((a) => !byArm.has(a))) throw new Error("F2: a re-measured point has no second run");
  return { runs, second: m.runs, round: m.round };
}

/** Discarded JIT warm-up on the warm-up seeds (#117's warm-up with every primary-engine call on Amendment G's engine; E1 and D1 included). */
export function warmupG(warmupSeed: number, env: EnvTRC1, dir: string, frozen: CostModelACVR2) {
  const gens = [{ family: "subst" as const, L: 6, k: 6 }, { family: "iid" as const, L: 6, k: 12 }, { family: "mutsubst" as const, L: 6, k: 6, mu: 0.02 }];
  const store = new StoreB(env);
  const t0 = Date.now();
  const path = join(dir, `warmup-${process.pid}.jsonl`);
  gens.forEach((g, i) => {
    const tokens = generateTokensTRC1({ ...g, seed: warmupSeed + i });
    collectE(); runFlatTRC1(tokens); collectE(); runCellsTRC1(tokens); collectE(); runRecursiveTRC1(tokens); collectE(); runCompressedTRC1(tokens, { kind: "tau", tau: 0.5 });
    for (let d = 0; d <= g.L; d += 1) for (let rep = 0; rep < SWEEP_REPEATS_E; rep += 1) { collectE(); runACVR2G(tokens, { kind: "fixed", depth: d }, { store: store.view(), env, rng: prngTRC1(warmupSeed + 200 + d), journalPath: path, label: `warmup-${i}-${d}`, policyId: "warmup", frozen, refined: frozen }); }
    collectE();
    runACVR2G(tokens, 0.5, { store, env, rng: prngTRC1(warmupSeed + 100 + i), journalPath: path, label: `warmup-${i}`, policyId: "warmup", frozen, refined: frozen });
  });
  rmSync(path, { force: true });
  return { workloads: gens.length, ms: Date.now() - t0, note: "discarded; JIT warm-up on the warm-up seeds" };
}
