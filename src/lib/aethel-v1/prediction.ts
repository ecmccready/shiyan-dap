/**
 * Aethel Node v1.0 — cost prediction with evidence-gated refinement. The frozen predictor is the measured ms-per-operation
 * of the first verified observation of a (context, arm) times the workload's baseline operation count. Refinement follows
 * the principle established in TRC-1 Amendment I (read here, nothing sealed is imported or changed): apply a residual
 * correction only when recent residual bias is evidenced (|mean| > z·sd/√n over a window) AND the correction has positive
 * prequential gain on that window; otherwise return the frozen prediction exactly.
 */
export type RefinementConfig = { readonly window: number; readonly minResiduals: number; readonly z: number; readonly minPrequential: number };
export const DEFAULT_REFINEMENT: RefinementConfig = { window: 6, minResiduals: 3, z: 2, minPrequential: 2 };

export type Prediction = { readonly frozenMs: number; readonly refinedMs: number; readonly fired: boolean; readonly correction: number };

function mean(xs: readonly number[]): number {
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}
function sd(xs: readonly number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) * (x - m), 0) / (xs.length - 1));
}

export class CostPredictor {
  private frozenRate = new Map<string, number>();
  private residuals = new Map<string, number[]>();
  constructor(private readonly cfg: RefinementConfig = DEFAULT_REFINEMENT) {}

  hasModel(key: string): boolean {
    return this.frozenRate.has(key);
  }

  /** Freeze the rate from the first verified observation; later observations never change it. */
  freeze(key: string, msPerOp: number): void {
    if (!this.frozenRate.has(key) && msPerOp > 0 && Number.isFinite(msPerOp)) this.frozenRate.set(key, msPerOp);
  }

  /** Seed a frozen rate from transferred experience (another family playing the same role). */
  freezeFromTransfer(key: string, msPerOp: number): void {
    this.freeze(key, msPerOp);
  }

  predict(key: string, ops: number): Prediction | null {
    const rate = this.frozenRate.get(key);
    if (rate === undefined) return null;
    const frozenMs = rate * ops;
    const r = (this.residuals.get(key) ?? []).slice(-this.cfg.window);
    if (r.length < this.cfg.minResiduals) return { frozenMs, refinedMs: frozenMs, fired: false, correction: 0 };
    const m = mean(r);
    const evidenced = Math.abs(m) > this.cfg.z * (sd(r) / Math.sqrt(r.length));
    let gain = 0;
    let scored = 0;
    for (let j = this.cfg.minPrequential; j < r.length; j += 1) {
      const prior = mean(r.slice(0, j));
      gain += Math.abs(r[j]) - Math.abs(r[j] - prior);
      scored += 1;
    }
    if (!evidenced || scored === 0 || !(gain > 0)) return { frozenMs, refinedMs: frozenMs, fired: false, correction: 0 };
    return { frozenMs, refinedMs: frozenMs * Math.exp(m), fired: true, correction: m };
  }

  /** Record the realised cost against the frozen prediction (residual on the log scale). */
  observe(key: string, ops: number, actualMs: number): void {
    const rate = this.frozenRate.get(key);
    if (rate === undefined || !(actualMs > 0)) return;
    const list = this.residuals.get(key) ?? [];
    list.push(Math.log(actualMs / (rate * ops)));
    this.residuals.set(key, list);
  }
}
