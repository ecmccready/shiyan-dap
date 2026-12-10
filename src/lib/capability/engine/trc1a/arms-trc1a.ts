/**
 * TRC-1 Amendment A — amended arms D′ (ablation) and E′ (primary) and the fixed-depth sweep E′@d. A, B and C are TRC-1's
 * arm functions imported unchanged (same baselines, same memo). D′ and E′ use TRC-1's contract, leaf kernel, operators
 * (promoteValuesTRC1 / closeValuesTRC1), interning and Merkle digests unchanged, and the same learned-tau stopping rule.
 * E′ differs from TRC-1's E only by the lean store (M2): same front end, same admission rules A1-A5, same independent
 * one-level verification of every unit it computes before retaining it, same journal batch per workload. Every phase is measured with
 * process.hrtime.bigint and every primitive operation is counted. Software-runtime evidence on CPUs only.
 */
import { OpsTRC1, leafMatrixTRC1, matEqTRC1, matHashTRC1, matVecTRC1, MOD_TRC1, type MatTRC1 } from "../trc1/algebra-trc1";
import { closeValuesTRC1, leafProvenanceTRC1, promoteValuesTRC1, tetProvenanceTRC1, verifyLeafValueTRC1 } from "../trc1/tetra-trc1";
import { compressionRatioTRC1, internLeavesTRC1, internLevelTRC1, merkleRootTRC1, reconstructTRC1, type CompressedTRC1 } from "../trc1/compress-trc1";
import { ACTIONS_TRC1, type ActionTRC1, type LedgerTRC1 } from "../trc1/acvr-trc1";
import { WORKLOAD_CONTRACT_TRC1 } from "../trc1/contract-trc1";
import type { EnvTRC1 } from "../trc1/air2a-adapter-trc1";
import { admitTRC1A, type StoreLikeTRC1A } from "./self-trc1a";

export type PhaseKey = "leaf" | "keys" | "compose" | "provenance" | "verify" | "reconstruct" | "memory" | "fold";
export class Clock {
  ns: Record<PhaseKey, number> = { leaf: 0, keys: 0, compose: 0, provenance: 0, verify: 0, reconstruct: 0, memory: 0, fold: 0 };
  private readonly start = process.hrtime.bigint();
  private t = this.start;
  mark(k: PhaseKey): void { const x = process.hrtime.bigint(); this.ns[k] += Number(x - this.t); this.t = x; }
  total(): number { return Number(this.t - this.start); }
}
export const zeroActions = (): Record<ActionTRC1, number> => Object.fromEntries(ACTIONS_TRC1.map((a) => [a, 0])) as Record<ActionTRC1, number>;

export type RunTRC1A = { readonly ledger: LedgerTRC1 & { readonly checksumRechecks: number }; readonly value: MatTRC1 };
export type PlanTRC1A = { kind: "tau"; tau: number } | { kind: "fixed"; depth: number };

export function foldIds(ids: Int32Array, vals: readonly MatTRC1[], ops: OpsTRC1): MatTRC1 {
  let acc = vals[ids[0]!]!;
  for (let i = 1; i < ids.length; i += 1) acc = closeValuesTRC1(acc, vals[ids[i]!]!, ops);
  return acc;
}

/** Compression front end (TRC-1's, unchanged in behaviour): leaf interning, per-level keys with the online stopping decision, per-unit Merkle provenance. */
export function compressFront(tokens: Uint8Array, plan: PlanTRC1A, ops: OpsTRC1, c: Clock, actions: Record<ActionTRC1, number>) {
  const { ids, leafTokens } = internLeavesTRC1(tokens, ops);
  c.mark("keys");
  const provs: string[][] = [Array.from(leafTokens, (t) => leafProvenanceTRC1(t))];
  ops.hash += leafTokens.length;
  c.mark("provenance");
  const levels: Int32Array[] = [];
  const ratios: number[] = [];
  let cur = ids;
  let l = 0;
  while (cur.length >= 4) {
    if (plan.kind === "fixed" && l >= plan.depth) break;
    const s = internLevelTRC1(cur, ops);
    c.mark("keys");
    ratios.push(s.ratio);
    if (plan.kind === "tau" && s.ratio < plan.tau) { actions.STOP += 1; break; }
    l += 1;
    levels.push(s.children);
    const below = provs[l - 1]!;
    const here: string[] = new Array<string>(s.unique);
    const ch = s.children;
    for (let i = 0; i < s.unique; i += 1) here[i] = tetProvenanceTRC1(l, [below[ch[4 * i]!]!, below[ch[4 * i + 1]!]!, below[ch[4 * i + 2]!]!, below[ch[4 * i + 3]!]!]);
    ops.hash += s.unique;
    provs.push(here);
    c.mark("provenance");
    cur = s.next;
  }
  const comp: CompressedTRC1 = { n: tokens.length, L: Math.round(Math.log(tokens.length) / Math.log(4)), depth: l, leafTokens, levels, top: cur, ratios: ratios.slice(0, l) };
  return { comp, provs, ratios };
}

export function backEnd(tokens: Uint8Array, comp: CompressedTRC1, provs: string[][], ops: OpsTRC1, c: Clock) {
  const back = reconstructTRC1(comp, ops);
  let same = back.length === tokens.length;
  for (let i = 0; same && i < back.length; i += 1) if (back[i] !== tokens[i]) same = false;
  ops.cmp += tokens.length;
  c.mark("reconstruct");
  const merkleRoot = merkleRootTRC1(comp.depth, comp.n, provs[comp.depth]!, comp.top);
  ops.hash += 3;
  c.mark("provenance");
  return { reconstructed: same, merkleRoot };
}

export const randomVector = (rng: () => number) => Float64Array.from({ length: 4 }, () => (rng() % (MOD_TRC1 - 1)) + 1);

export type SelfContextTRC1A = { readonly store: StoreLikeTRC1A; readonly env: EnvTRC1; readonly rng: () => number; readonly journalPath: string; readonly label: string };

/**
 * E′ — recursive compression with verified .self(): the front end, then top-down evaluation with safe admission (A1-A5),
 * independent one-level verification of every unit it computes (before retaining it), retention and one journal batch
 * per workload. A number plan is the learned tau (online stopping); a fixed plan is the sweep E′@d. The outcome itself is
 * always compared with the oracle by the launcher.
 */
export function runSelfTRC1A(tokens: Uint8Array, plan: number | PlanTRC1A, ctx: SelfContextTRC1A): RunTRC1A {
  const ops = new OpsTRC1();
  const c = new Clock();
  const actions = zeroActions();
  const { comp, provs, ratios } = compressFront(tokens, typeof plan === "number" ? { kind: "tau", tau: plan } : plan, ops, c, actions);
  const running = { env: ctx.env, contract: WORKLOAD_CONTRACT_TRC1 };
  const vals: (MatTRC1 | null)[][] = provs.map((p) => new Array<MatTRC1 | null>(p.length).fill(null));
  let checks = 0, failedChecks = 0, rechecks = 0;
  const evalNode = (level: number, id: number): MatTRC1 => {
    const have = vals[level]![id];
    if (have) return have;
    const prov = provs[level]![id]!;
    const rec = ctx.store.get(prov);
    let v: MatTRC1;
    const adm = rec ? admitTRC1A(rec, prov, running) : null;
    if (adm) { ops.hash += adm.recomputedChecksum ? 1 : 0; rechecks += adm.recomputedChecksum ? 1 : 0; }
    if (adm && adm.action !== "COMPUTE") {
      v = adm.value!;
      ops.mem += 1;
      actions[adm.action] += 1;
    } else {
      actions.COMPUTE += 1;
      if (level === 0) {
        const token = comp.leafTokens[id]!;
        v = leafMatrixTRC1(token, ops);
        const ok = verifyLeafValueTRC1(token, v, randomVector(ctx.rng), ops);
        checks += 1;
        if (!ok) failedChecks += 1;
        else if (ctx.store.put(ctx.store.makeRecord(prov, level, v, true))) { actions.LEARN += 1; ops.hash += 1; ops.mem += 16; }
      } else {
        const ch = comp.levels[level - 1]!;
        const k0 = evalNode(level - 1, ch[4 * id]!), k1 = evalNode(level - 1, ch[4 * id + 1]!), k2 = evalNode(level - 1, ch[4 * id + 2]!), k3 = evalNode(level - 1, ch[4 * id + 3]!);
        v = promoteValuesTRC1(k0, k1, k2, k3, ops).e03;
        const r = randomVector(ctx.rng);
        const y = matVecTRC1(k0, matVecTRC1(k1, matVecTRC1(k2, matVecTRC1(k3, r, ops), ops), ops), ops);
        const ok = matEqTRC1(matVecTRC1(v, r, ops), y);
        checks += 1;
        if (!ok) failedChecks += 1;
        else if (ctx.store.put(ctx.store.makeRecord(prov, level, v, true))) { actions.LEARN += 1; ops.hash += 1; ops.mem += 16; }
      }
    }
    vals[level]![id] = v;
    return v;
  };
  const top = comp.top;
  const d = comp.depth;
  const topVals: MatTRC1[] = new Array<MatTRC1>(provs[d]!.length);
  for (let i = 0; i < top.length; i += 1) { const id = top[i]!; if (!topVals[id]) topVals[id] = evalNode(d, id); }
  c.mark("compose");
  const v = foldIds(top, topVals, ops);
  c.mark("fold");
  const b = backEnd(tokens, comp, provs, ops, c);
  const p = ctx.store.persist(ctx.journalPath, ctx.label);
  ops.mem += 16 * p.records;
  c.mark("memory");
  const total = c.total();
  return {
    value: v,
    ledger: {
      ns: { ...c.ns, total }, ops: ops.snapshot(), actions, depth: d, ratios, compressionRatio: compressionRatioTRC1(comp), bytesStored: p.bytes, valueSha256: matHashTRC1(v),
      merkleRoot: b.merkleRoot, reconstructed: b.reconstructed, selfChecks: { run: checks, failed: failedChecks }, checksumRechecks: rechecks,
    },
  };
}

/** The key-only pass of the induced-depth learning sweep (M1): per-level duplicate ratios up to depth L (measured, charged). */
export function keyPassTRC1A(tokens: Uint8Array): { ratios: number[]; ns: number; ops: number } {
  const ops = new OpsTRC1();
  const t0 = process.hrtime.bigint();
  let cur = internLeavesTRC1(tokens, ops).ids;
  const ratios: number[] = [];
  while (cur.length >= 4) { const s = internLevelTRC1(cur, ops); ratios.push(s.ratio); cur = s.next; }
  return { ratios, ns: Number(process.hrtime.bigint() - t0), ops: ops.snapshot().total };
}
