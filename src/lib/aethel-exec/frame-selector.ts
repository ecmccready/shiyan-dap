/**
 * aethel.exec/1 — pure TypeScript port of the ACV-2.8 predictive selector.
 *
 * Source of truth: selectorModel() in scripts/acv-2-8-predictive-drive.ts (sealed SEALED_MET, seal SHA-256
 * 902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d). That function cannot be imported at runtime because
 * its script runs simulations at module load, so the logic is ported here line for line.
 *
 * Isolation: this module imports nothing. It does not import the sealed ACV-2.8 contract, src/scp, Level 4 or an app route;
 * the frozen constants are mirrored below and scripts/check-aethel-exec.ts asserts they equal the sealed MECHANISMS (gate G3)
 * and that the port reproduces every recorded RTL selector code (gate G2). No clock, randomness or environment is read.
 */

/** Frozen mechanism constants, mirrored from src/acv/acv28-predictive-contract.ts MECHANISMS (parity checked, never tuned). */
export const EXEC_MECHANISMS = {
  kReplay: 12,
  lookaheadDepth: 16,
  denseEvents: 16,
  maxPeriod: 8,
  escapeEvents: 16,
} as const;

/** Selector codes, identical to the sealed testbench: 0 lookahead->N=4, 1 lookahead->K1 replay, 2 K1-direct, 3 K1-direct escaped to N=4. */
export type SelectorCode = 0 | 1 | 2 | 3;

export const SELECTOR_ROUTES: Readonly<Record<SelectorCode, { readonly route: string; readonly label: string }>> = {
  0: { route: "LOOKAHEAD_COMMIT_N4", label: "lookahead, committed to N=4 full scan" },
  1: { route: "LOOKAHEAD_REPLAY_K1", label: "lookahead, replayed into K1 (frame ended with at most kReplay events)" },
  2: { route: "K1_DIRECT", label: "K1-direct (confident sparse prediction)" },
  3: { route: "K1_DIRECT_ESCAPED_N4", label: "K1-direct, escaped to N=4 after escapeEvents events" },
};

/** Port of selectorModel(eventsPerFrame). Same inputs give the same codes on any JS runtime. */
export function selectFrames(eventsPerFrame: readonly number[]): SelectorCode[] {
  const { kReplay, denseEvents, escapeEvents, maxPeriod } = EXEC_MECHANISMS;
  const h: boolean[] = [];
  let mode: "LA" | "KD" = "LA";
  const codes: SelectorCode[] = [];
  for (let t = 0; t < eventsPerFrame.length; t++) {
    const e = eventsPerFrame[t];
    if (mode === "LA") codes.push(e > kReplay ? 0 : 1);
    else codes.push(e > escapeEvents ? 3 : 2);
    h.push(e >= denseEvents);
    let bestL = -1;
    let bestP = 1;
    for (let p = 1; p <= maxPeriod; p++) {
      let L = 0;
      for (let i = t; i >= 0; i--) {
        if (i - p >= 0 && h[i] === h[i - p]) L++;
        else break;
      }
      if (L > bestL) { bestL = L; bestP = p; }
    }
    const k = t + 1 - bestP;
    const predictedSparse = k >= 0 && k < h.length && h[k] === false;
    mode = bestL >= Math.max(2, bestP) && predictedSparse ? "KD" : "LA";
  }
  return codes;
}
