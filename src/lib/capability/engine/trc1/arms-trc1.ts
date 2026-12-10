/**
 * TRC-1 + ACVR-1 experiment arms A-E and the fixed-depth sweep E@d. Every arm uses the same contract, leaf kernel and
 * operators (promoteValuesTRC1 / closeValuesTRC1 / internLevelTRC1); wall-clock per phase is measured with
 * process.hrtime.bigint and every primitive operation is counted. Pure functions of their inputs except for time (and,
 * for E, the store it is given). Software-runtime evidence on CPUs only; no hardware claim.
 */
import { OpsTRC1, leafMatrixTRC1, matHashTRC1, type MatTRC1 } from "./algebra-trc1";
import { closeValuesTRC1, leafProvenanceTRC1, promoteValuesTRC1, tetProvenanceTRC1, verifyLeafValueTRC1 } from "./tetra-trc1";
import { internLeavesTRC1, internLevelTRC1, merkleRootTRC1, reconstructTRC1, compressionRatioTRC1, type CompressedTRC1 } from "./compress-trc1";
import { admitTRC1, ACTIONS_TRC1, type ActionTRC1, type LedgerTRC1 } from "./acvr-trc1";
import { WORKLOAD_CONTRACT_TRC1 } from "./contract-trc1";
import { matEqTRC1, matVecTRC1, MOD_TRC1 } from "./algebra-trc1";
import type { StoreLikeTRC1 } from "./self-trc1";
import type { EnvTRC1 } from "./air2a-adapter-trc1";

type PhaseKey = "leaf" | "keys" | "compose" | "provenance" | "verify" | "reconstruct" | "memory" | "fold";
class Clock {
  ns: Record<PhaseKey, number> = { leaf: 0, keys: 0, compose: 0, provenance: 0, verify: 0, reconstruct: 0, memory: 0, fold: 0 };
  private readonly start = process.hrtime.bigint();
  private t = this.start;
  mark(k: PhaseKey): void { const x = process.hrtime.bigint(); this.ns[k] += Number(x - this.t); this.t = x; }
  total(): number { return Number(this.t - this.start); }
}
const zeroActions = (): Record<ActionTRC1, number> => Object.fromEntries(ACTIONS_TRC1.map((a) => [a, 0])) as Record<ActionTRC1, number>;

export type RunTRC1 = { readonly ledger: LedgerTRC1; readonly value: MatTRC1 };

function finish(c: Clock, ops: OpsTRC1, value: MatTRC1, extra: Partial<Omit<LedgerTRC1, "ns" | "ops" | "valueSha256">> & { depth: number }): RunTRC1 {
  const total = c.total();
  return {
    value,
    ledger: {
      ns: { ...c.ns, total }, ops: ops.snapshot(), actions: extra.actions ?? zeroActions(), depth: extra.depth, ratios: extra.ratios ?? [], compressionRatio: extra.compressionRatio ?? null,
      bytesStored: extra.bytesStored ?? 0, valueSha256: matHashTRC1(value), merkleRoot: extra.merkleRoot ?? null, reconstructed: extra.reconstructed ?? null, selfChecks: extra.selfChecks ?? { run: 0, failed: 0 },
    },
  };
}

function leaves(tokens: Uint8Array, ops: OpsTRC1) {
  const { ids, leafTokens } = internLeavesTRC1(tokens, ops);
  const vals: MatTRC1[] = Array.from(leafTokens, (t) => leafMatrixTRC1(t, ops));
  return { ids, leafTokens, vals };
}

function foldIds(ids: Int32Array, vals: readonly MatTRC1[], ops: OpsTRC1): MatTRC1 {
  let acc = vals[ids[0]!]!;
  for (let i = 1; i < ids.length; i += 1) acc = closeValuesTRC1(acc, vals[ids[i]!]!, ops);
  return acc;
}

/** A — flat computation: strict left-to-right product with a per-token leaf memo. */
export function runFlatTRC1(tokens: Uint8Array): RunTRC1 {
  const ops = new OpsTRC1();
  const c = new Clock();
  const { ids, vals } = leaves(tokens, ops);
  c.mark("leaf");
  const v = foldIds(ids, vals, ops);
  c.mark("fold");
  return finish(c, ops, v, { depth: 0 });
}

/** B — nonrecursive tetrahedral composition: one level of cells with a one-level memo of identical cells, closure fold. */
export function runCellsTRC1(tokens: Uint8Array): RunTRC1 {
  const ops = new OpsTRC1();
  const c = new Clock();
  const { ids, vals } = leaves(tokens, ops);
  c.mark("leaf");
  if (tokens.length < 4) { const v = foldIds(ids, vals, ops); c.mark("fold"); return finish(c, ops, v, { depth: 0 }); }
  const s = internLevelTRC1(ids, ops);
  c.mark("keys");
  const cells: MatTRC1[] = [];
  const ch = s.children;
  for (let i = 0; i < ch.length; i += 4) cells.push(promoteValuesTRC1(vals[ch[i]!]!, vals[ch[i + 1]!]!, vals[ch[i + 2]!]!, vals[ch[i + 3]!]!, ops).e03);
  c.mark("compose");
  const v = foldIds(s.next, cells, ops);
  c.mark("fold");
  return finish(c, ops, v, { depth: 1, ratios: [s.ratio] });
}

/** C — recursive composition without compression: promotion at every level to depth L, every node built. */
export function runRecursiveTRC1(tokens: Uint8Array): RunTRC1 {
  const ops = new OpsTRC1();
  const c = new Clock();
  const { ids, vals } = leaves(tokens, ops);
  c.mark("leaf");
  let cur: MatTRC1[] = Array.from(ids, (id) => vals[id]!);
  let depth = 0;
  while (cur.length >= 4) {
    const next: MatTRC1[] = new Array<MatTRC1>(cur.length / 4);
    for (let i = 0; i < next.length; i += 1) next[i] = promoteValuesTRC1(cur[4 * i]!, cur[4 * i + 1]!, cur[4 * i + 2]!, cur[4 * i + 3]!, ops).e03;
    cur = next; depth += 1;
  }
  c.mark("compose");
  return finish(c, ops, cur[0]!, { depth });
}

export type Plan = { kind: "tau"; tau: number } | { kind: "fixed"; depth: number };

/** Compression front end shared by D and E: leaf interning, level-by-level keys with the online stopping decision, per-unit Merkle provenance. */
function compressFront(tokens: Uint8Array, plan: Plan, ops: OpsTRC1, c: Clock, actions: Record<ActionTRC1, number>) {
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

function backEnd(tokens: Uint8Array, comp: CompressedTRC1, provs: string[][], ops: OpsTRC1, c: Clock) {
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

/** D — recursive composition with compression (tau plan: learned online stopping; a fixed plan compresses to exactly depth d). */
export function runCompressedTRC1(tokens: Uint8Array, plan: Plan): RunTRC1 {
  const ops = new OpsTRC1();
  const c = new Clock();
  const actions = zeroActions();
  const { comp, provs, ratios } = compressFront(tokens, plan, ops, c, actions);
  let vals: MatTRC1[] = Array.from(comp.leafTokens, (t) => leafMatrixTRC1(t, ops));
  actions.COMPUTE += vals.length;
  c.mark("leaf");
  for (let l = 1; l <= comp.depth; l += 1) {
    const ch = comp.levels[l - 1]!;
    const next: MatTRC1[] = new Array<MatTRC1>(ch.length / 4);
    for (let i = 0; i < next.length; i += 1) next[i] = promoteValuesTRC1(vals[ch[4 * i]!]!, vals[ch[4 * i + 1]!]!, vals[ch[4 * i + 2]!]!, vals[ch[4 * i + 3]!]!, ops).e03;
    actions.COMPUTE += next.length;
    vals = next;
  }
  c.mark("compose");
  const v = foldIds(comp.top, vals, ops);
  c.mark("fold");
  const b = backEnd(tokens, comp, provs, ops, c);
  return finish(c, ops, v, { depth: comp.depth, ratios, actions, compressionRatio: compressionRatioTRC1(comp), merkleRoot: b.merkleRoot, reconstructed: b.reconstructed });
}

const randomVector = (rng: () => number) => Float64Array.from({ length: 4 }, () => (rng() % (MOD_TRC1 - 1)) + 1);

export type SelfContextTRC1 = { readonly store: StoreLikeTRC1; readonly env: EnvTRC1; readonly rng: () => number; readonly journalPath: string; readonly label: string };

/** E — recursive compression with verified .self(): D's front end, then top-down evaluation with safe admission, independent verification and retention. A number is the learned tau (online stopping); a fixed plan is the sweep E@d. */
export function runSelfTRC1(tokens: Uint8Array, plan: number | Plan, ctx: SelfContextTRC1): RunTRC1 {
  const ops = new OpsTRC1();
  const c = new Clock();
  const actions = zeroActions();
  const { comp, provs, ratios } = compressFront(tokens, typeof plan === "number" ? { kind: "tau", tau: plan } : plan, ops, c, actions);
  const running = { env: ctx.env, contract: WORKLOAD_CONTRACT_TRC1 };
  const vals: (MatTRC1 | null)[][] = provs.map((p) => new Array<MatTRC1 | null>(p.length).fill(null));
  let checks = 0, failedChecks = 0;
  const evalNode = (level: number, id: number): MatTRC1 => {
    const have = vals[level]![id];
    if (have) return have;
    const prov = provs[level]![id]!;
    const rec = ctx.store.get(prov);
    let adm: ReturnType<typeof admitTRC1>;
    if (rec) { adm = admitTRC1(rec, prov, running); ops.hash += 1; } else adm = { action: "COMPUTE", reasons: ["A1 no record"] };
    let v: MatTRC1;
    if (adm.action !== "COMPUTE") {
      v = Float64Array.from(rec!.value);
      ops.mem += 16;
      actions[adm.action] += 1;
    } else {
      actions.COMPUTE += 1;
      let ok: boolean;
      const r = randomVector(ctx.rng);
      if (level === 0) {
        const token = comp.leafTokens[id]!;
        v = leafMatrixTRC1(token, ops);
        ok = verifyLeafValueTRC1(token, v, r, ops);
      } else {
        const ch = comp.levels[level - 1]!;
        const kids = [evalNode(level - 1, ch[4 * id]!), evalNode(level - 1, ch[4 * id + 1]!), evalNode(level - 1, ch[4 * id + 2]!), evalNode(level - 1, ch[4 * id + 3]!)];
        v = promoteValuesTRC1(kids[0]!, kids[1]!, kids[2]!, kids[3]!, ops).e03;
        let y: Float64Array<ArrayBufferLike> = r;
        for (let i = 3; i >= 0; i -= 1) y = matVecTRC1(kids[i]!, y, ops);
        ok = matEqTRC1(matVecTRC1(v, r, ops), y);
      }
      checks += 1;
      if (!ok) failedChecks += 1;
      else if (ctx.store.put(ctx.store.makeRecord(prov, level, v, true))) { actions.LEARN += 1; ops.hash += 1; ops.mem += 16; }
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
  return finish(c, ops, v, { depth: d, ratios, actions, compressionRatio: compressionRatioTRC1(comp), merkleRoot: b.merkleRoot, reconstructed: b.reconstructed, bytesStored: p.bytes, selfChecks: { run: checks, failed: failedChecks } });
}
