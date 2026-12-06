/**
 * AR-3a (AR-3 Amendment A) warm-memory pricing. AR-3 priced every warm-continuation candidate by re-simulating the whole
 * held chain plus the new repeat (cost growing with the chain: 232,872 over AR-3, more than its 47,679 shortfall).
 * AR-3a replaces that one step with a bounded check, everything else in the AR-3 policy unchanged:
 *   1. read the slot's verified warm summary (16 words, fixed cost, checksum verified); if it holds a measured warm
 *      execution for the held scale and the belief class (recurring / new inputs), the prediction is that value plus the
 *      drift bound D;
 *   2. otherwise re-simulate a bounded window of K = 1 repeat: the held memory is priced as if it held only the previous
 *      repeat (the unchanged AR-3 predictWarm on a one-repeat chain), so the cost never grows with the chain.
 * K and D are derived from the committed AR-3 fixture (deriveWarmBoundFromAR3); no free parameter. A summary is written
 * by Workspace A only after a warm block was bit-exact, its receipt decoded with matching views, the decoded spend equal
 * to the measured execution, and its input transition measured. Software operation counts only. Does not write Level 4.
 */
import type { Prices, Shape } from "../virtual-silicon/estimator-v14";
import type { MeterAR3 } from "./ledger-ar3";
import { predictWarm, tagged, type Belief, type MemoryScale } from "./policy-ar3";

/** Window of the bounded re-simulation, in repeats. Derived from AR-3 (see WARM_BOUND_DERIVATION_AR3A). */
export const WARM_WINDOW_K_AR3A = 1;
/** Drift bound added to a summary value. Derived from AR-3 (see WARM_BOUND_DERIVATION_AR3A). */
export const WARM_DRIFT_D_AR3A = 1260;

export const WARM_BOUND_DERIVATION_AR3A =
  "Both constants are computed from fixtures/capability/ar-3.json (fixture_sha256 1f24b0583f8836f1bb2acb356079202ad48bb213c5c495f2f60e48c5f1fd8968) by deriveWarmBoundFromAR3, and the seal asserts the result equals the declared constants. " +
  "D = max over pairs of consecutive warm blocks of the same slot with the same measured transition (multi.blocks[] with warm = true, grouped by slot, ordered by repeat, transition equal and not null) of |execution(r) - execution(r-1)|. " +
  "K = the largest distance, in repeats, over which AR-3 measured an input recurrence: every entry of multi.learning.observations compares a repeat with the shared record of the immediately preceding repeat only, so K = 1; and AR-3's one-repeat-chain predictions whose belief the probe confirmed were exact (multi.blocks[] at repeat 2 with transition 'new-inputs': predicted = execution).";

/** Recompute K and D from the AR-3 fixture text (pure; used at seal time and by the check). */
export function deriveWarmBoundFromAR3(fixtureText: string) {
  const f = JSON.parse(fixtureText) as { fixture_sha256: string; multi: { blocks: { repeat: number; slot: string; warm: boolean; transition: string | null; execution: number; predicted: number }[]; learning: { observations: { repeat: number; slot: number }[] }; decisions: { repeat: number; position: number }[] } };
  const warm = f.multi.blocks.filter((b) => b.warm);
  const pairs: { slot: string; from: number; to: number; transition: string; delta: number }[] = [];
  for (const slot of [...new Set(warm.map((b) => b.slot))]) {
    const list = warm.filter((b) => b.slot === slot).sort((a, b) => a.repeat - b.repeat);
    for (let i = 1; i < list.length; i += 1) {
      const a = list[i - 1]!;
      const b = list[i]!;
      if (b.repeat === a.repeat + 1 && a.transition !== null && a.transition === b.transition) pairs.push({ slot, from: a.repeat, to: b.repeat, transition: a.transition, delta: Math.abs(b.execution - a.execution) });
    }
  }
  const drift = Math.max(...pairs.map((p) => p.delta));
  const window = f.multi.learning.observations.length > 0 ? 1 : 0;
  const confirmedOneRepeat = warm.filter((b) => b.repeat === 2 && b.transition === "new-inputs");
  return { fixtureSha256: f.fixture_sha256, drift, window, pairs, oneRepeatExact: confirmedOneRepeat.map((b) => ({ slot: b.slot, predicted: b.predicted, execution: b.execution, exact: b.predicted === b.execution })) };
}

// ---------------------------------------------------------------------------
// Verified warm summary: 16 words per slot

export type SummaryClass = "same" | "new";
const COMBOS: readonly [MemoryScale, SummaryClass][] = [["L1-reuse", "same"], ["L1-reuse", "new"], ["L2-reuse", "same"], ["L2-reuse", "new"]];
export const SUMMARY_WORDS_AR3A = 16;
export type SummaryEntries = Record<string, { measured: number; repeat: number } | null>;
const comboKey = (scale: MemoryScale, cls: SummaryClass) => `${scale}|${cls}`;
export const classOf = (belief: Belief): SummaryClass => (belief === "same-inputs" ? "same" : "new");

/** Fletcher-style check words over 16-bit data words (detects any single altered word). */
function checkWords(data: readonly number[]): [number, number] {
  let s1 = 0;
  let s2 = 0;
  for (const word of data) { s1 = (s1 + word) % 65535; s2 = (s2 + s1) % 65535; }
  return [s1, s2];
}

export function encodeSummary(slot: number, holder: number, entries: SummaryEntries): number[] {
  const data = [slot, holder];
  for (const [scale, cls] of COMBOS) {
    const e = entries[comboKey(scale, cls)] ?? null;
    data.push(e ? Math.floor(e.measured / 65536) : 0, e ? e.measured % 65536 : 0, e ? e.repeat : 0);
  }
  return [...data, ...checkWords(data)];
}

export function decodeSummary(words: readonly number[]): { slot: number; holder: number; entries: SummaryEntries } | null {
  if (words.length !== SUMMARY_WORDS_AR3A) return null;
  const data = words.slice(0, 14);
  const [s1, s2] = checkWords(data);
  if (s1 !== words[14] || s2 !== words[15]) return null;
  const entries: SummaryEntries = {};
  COMBOS.forEach(([scale, cls], i) => {
    const hi = data[2 + 3 * i]!;
    const lo = data[3 + 3 * i]!;
    const repeat = data[4 + 3 * i]!;
    entries[comboKey(scale, cls)] = repeat > 0 ? { measured: hi * 65536 + lo, repeat } : null;
  });
  return { slot: data[0]!, holder: data[1]!, entries };
}

/** Charges: write = 4 ops per data word for the check words + 1 op and 1 memory op per stored word; read = 1 op and 1 memory op per word + 4 ops per data word + 2 compares. */
export const SUMMARY_WRITE_COST_AR3A = { totalOps: 4 * 14 + SUMMARY_WORDS_AR3A, memoryOps: SUMMARY_WORDS_AR3A } as const;
export const SUMMARY_READ_COST_AR3A = { totalOps: SUMMARY_WORDS_AR3A + 4 * 14 + 2, memoryOps: SUMMARY_WORDS_AR3A } as const;

export const PRICING_RULE_AR3A =
  `Warm-candidate pricing (the only policy step AR-3a changes). Workspace A reads the slot's summary in shared/warm-summary/<slot position> (${SUMMARY_WORDS_AR3A} words: slot, holder, then for each of L1/recurring, L1/new, L2/recurring, L2/new the last measured warm execution as two 16-bit words and its repeat, then two Fletcher check words), charged ${SUMMARY_READ_COST_AR3A.totalOps} ops of which ${SUMMARY_READ_COST_AR3A.memoryOps} memory ops, and recomputes the check words; a record whose check words do not match is rejected (treated as absent). The belief class is 'recurring' when the belief is 'same-inputs', else 'new' (the AR-3 prior). If the verified record holds an entry for the held scale and the class, prediction = entry + D (D = ${WARM_DRIFT_D_AR3A}; 2 ops, 1 memory op). Otherwise prediction = the unchanged AR-3 predictWarm on a window of K = ${WARM_WINDOW_K_AR3A} repeat (the previous repeat's plan as the whole held chain), charged exactly as in AR-3 (two simulates over at most two repeats). The learned warm correction (Mw/Pw) and the strict-less-than choice are unchanged. After a warm block is bit-exact, its receipt decoded with matching views and decoded spend equal to the measured execution, and its transition measured by the probe, Workspace A writes the entry for (held scale, measured class) = measured execution and the repeat, re-encodes the record, and stores it (${SUMMARY_WRITE_COST_AR3A.totalOps} ops, ${SUMMARY_WRITE_COST_AR3A.memoryOps} memory ops); when a slot's held memory is released the record is cleared (same write cost). A bounded check can misprice; outputs are still verified bit-exact and every consequence of a mispriced choice is in the measured execution.`;

/** The bounded warm price (uncorrected). `summary` is the verified record's entries, or null when absent or rejected. */
export function priceWarmBounded(meter: MeterAR3, prices: Prices, summary: SummaryEntries | null, plan: readonly (readonly string[])[], shape: Shape, scale: MemoryScale, belief: Belief, slotLabel: string): { predicted: number; source: "summary" | "window" } {
  const entry = summary?.[comboKey(scale, classOf(belief))] ?? null;
  meter.charge("decision", "workspace-A", `${slotLabel}: look up the summary entry for ${scale} / ${classOf(belief)}`, 2, 1);
  if (entry) {
    meter.charge("decision", "workspace-A", `${slotLabel}: prediction = summary entry + D`, 1, 0);
    return { predicted: entry.measured + WARM_DRIFT_D_AR3A, source: "summary" };
  }
  const window = { symbols: tagged(plan, 0), runs: shape.runs * WARM_WINDOW_K_AR3A, lastGeneration: 0 };
  return { predicted: predictWarm(meter, prices, window, plan, shape, scale, belief, `${slotLabel} (window K=${WARM_WINDOW_K_AR3A})`).predicted, source: "window" };
}

export function withEntry(entries: SummaryEntries | null, scale: MemoryScale, cls: SummaryClass, measured: number, repeat: number): SummaryEntries {
  const next: SummaryEntries = {};
  for (const [s, c] of COMBOS) next[comboKey(s, c)] = entries?.[comboKey(s, c)] ?? null;
  next[comboKey(scale, cls)] = { measured, repeat };
  return next;
}
